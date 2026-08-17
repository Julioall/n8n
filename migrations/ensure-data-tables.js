const path = require('path');
const sqlite3 = require('/usr/local/lib/node_modules/n8n/node_modules/.pnpm/sqlite3@5.1.7/node_modules/sqlite3');

const databasePath = path.join(process.env.N8N_USER_FOLDER || '/home/node/.n8n', 'database.sqlite');

const tables = {
  linkedin_queue: [
    ['queue_date', 'string'], ['rank', 'number'], ['status', 'string'],
    ['assunto', 'string'], ['texto_linkedin', 'string'], ['link_noticia', 'string'],
    ['imagem_url', 'string'], ['category', 'string'], ['hook_style', 'string'],
    ['framing_style', 'string'], ['cta_style', 'string'], ['hypothesis', 'string'],
    ['experiment_id', 'string'], ['selection_reason', 'string'], ['score', 'number'],
    ['created_at_ms', 'number'], ['published_at_ms', 'number'], ['post_urn', 'string'],
  ],
  linkedin_posts: [
    ['post_urn', 'string'], ['link_noticia', 'string'], ['assunto', 'string'],
    ['source_name', 'string'], ['category', 'string'], ['hook_style', 'string'],
    ['framing_style', 'string'], ['cta_style', 'string'], ['has_image', 'boolean'],
    ['copy_length', 'number'], ['experiment_id', 'string'], ['hypothesis', 'string'],
    ['published_at_ms', 'number'], ['next_measure_at_ms', 'number'],
    ['measurement_stage', 'number'], ['impressions', 'number'], ['members_reached', 'number'],
    ['reactions', 'number'], ['comments', 'number'], ['reshares', 'number'],
    ['saves', 'number'], ['sends', 'number'], ['link_clicks', 'number'],
    ['followers_gained', 'number'], ['profile_views', 'number'], ['last_measured_at_ms', 'number'],
    ['status', 'string'], ['text_linkedin', 'string'],
  ],
  linkedin_metrics: [
    ['post_urn', 'string'], ['link_noticia', 'string'], ['metric_stage', 'number'],
    ['captured_at_ms', 'number'], ['impressions', 'number'], ['members_reached', 'number'],
    ['reactions', 'number'], ['comments', 'number'], ['reshares', 'number'],
    ['saves', 'number'], ['sends', 'number'], ['link_clicks', 'number'],
    ['premium_cta_clicks', 'number'], ['followers_gained', 'number'], ['profile_views', 'number'],
    ['source', 'string'], ['raw_json', 'string'],
  ],
  linkedin_video_metrics: [
    ['post_urn', 'string'], ['metric_stage', 'number'], ['captured_at_ms', 'number'],
    ['video_plays', 'number'], ['video_viewers', 'number'], ['video_watch_time', 'number'],
    ['raw_json', 'string'],
  ],
  linkedin_profile_growth: [
    ['snapshot_date', 'string'], ['captured_at_ms', 'number'], ['followers_count', 'number'],
    ['followers_delta', 'number'], ['posts_since_last', 'number'], ['raw_json', 'string'],
  ],
  linkedin_comments: [
    ['post_urn', 'string'], ['comment_urn', 'string'], ['author_urn', 'string'],
    ['comment_text', 'string'], ['comment_class', 'string'], ['intent_score', 'number'],
    ['created_at_ms', 'number'], ['captured_at_ms', 'number'], ['raw_json', 'string'],
  ],
  linkedin_strategy: [
    ['strategy_key', 'string'], ['strategy_json', 'string'], ['exploration_rate', 'number'],
  ],
};

const db = new sqlite3.Database(databasePath);

const run = (sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, function onRun(error) {
    if (error) reject(error);
    else resolve(this);
  });
});

const get = (sql, params = []) => new Promise((resolve, reject) => {
  db.get(sql, params, (error, row) => error ? reject(error) : resolve(row));
});

const all = (sql, params = []) => new Promise((resolve, reject) => {
  db.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows));
});

const id = () => crypto.randomUUID();
const quoteIdentifier = (value) => `"${String(value).replaceAll('"', '""')}"`;
const sqliteType = (type) => ({ string: 'text', number: 'real', boolean: 'integer', date: 'datetime' }[type] || 'text');

async function migrate() {
  const project = await get("SELECT id FROM project WHERE type = 'personal' ORDER BY createdAt LIMIT 1");
  if (!project) throw new Error('No personal n8n project exists yet');

  for (const [name, columns] of Object.entries(tables)) {
    let table = await get('SELECT id FROM data_table WHERE projectId = ? AND name = ?', [project.id, name]);
    if (!table) {
      table = { id: id() };
      await run('INSERT INTO data_table (id, name, projectId) VALUES (?, ?, ?)', [table.id, name, project.id]);
    }

    const existing = new Set((await all('SELECT name FROM data_table_column WHERE dataTableId = ?', [table.id])).map((row) => row.name));
    let index = existing.size;
    for (const [columnName, type] of columns) {
      if (existing.has(columnName)) continue;
      await run(
        'INSERT INTO data_table_column (id, name, type, "index", dataTableId) VALUES (?, ?, ?, ?, ?)',
        [id(), columnName, type, index++, table.id],
      );
    }

    const physicalTableName = `data_table_user_${table.id}`;
    const physicalTable = quoteIdentifier(physicalTableName);
    const physicalColumns = [
      `${quoteIdentifier('id')} integer PRIMARY KEY AUTOINCREMENT NOT NULL`,
      `${quoteIdentifier('createdAt')} datetime NOT NULL DEFAULT (STRFTIME('%Y-%m-%d %H:%M:%f', 'NOW'))`,
      `${quoteIdentifier('updatedAt')} datetime NOT NULL DEFAULT (STRFTIME('%Y-%m-%d %H:%M:%f', 'NOW'))`,
      ...columns.map(([columnName, type]) => `${quoteIdentifier(columnName)} ${sqliteType(type)}`),
    ];
    await run(`CREATE TABLE IF NOT EXISTS ${physicalTable} (${physicalColumns.join(', ')})`);

    const physicalExisting = new Set((await all(`PRAGMA table_info(${physicalTable})`)).map((row) => row.name));
    for (const [columnName, type] of columns) {
      if (!physicalExisting.has(columnName)) {
        await run(`ALTER TABLE ${physicalTable} ADD COLUMN ${quoteIdentifier(columnName)} ${sqliteType(type)}`);
      }
    }
    console.log(`Data Table ready: ${name}`);
  }
}

migrate()
  .catch((error) => {
    console.error(`Data Table migration failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => db.close());
