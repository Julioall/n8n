# n8n + Ollama + LinkedIn

Stack Docker Compose para executar o n8n com Ollama e importar automaticamente os fluxos de `workflows/linkedin`.

## Configuração da VPS

1. Crie um registro DNS `A` para `n8n.novascript.com.br` apontando para o IP da VPS.
2. Copie `.env.example` para `.env` na VPS.
3. Gere uma `N8N_ENCRYPTION_KEY` exclusiva para a VPS e nunca a altere depois que credenciais forem criadas.
4. Configure o proxy reverso para encaminhar HTTPS de `n8n.novascript.com.br` para `127.0.0.1:5679`.
5. Suba a aplicação com `docker compose up -d`.

O proxy reverso deve terminar o TLS e encaminhar os cabeçalhos `Host`, `X-Forwarded-For` e `X-Forwarded-Proto`. O Compose mantém o n8n e o Ollama vinculados ao loopback da VPS; o Ollama não fica exposto diretamente na internet.

No LinkedIn, atualize a URL autorizada do aplicativo para:

```text
https://n8n.novascript.com.br/rest/oauth2-credential/callback
```

## Variáveis

Obrigatórias na VPS:

- `N8N_HOST`: `n8n.novascript.com.br`
- `N8N_PROTOCOL`: `https`
- `N8N_EDITOR_BASE_URL`: `https://n8n.novascript.com.br/`
- `WEBHOOK_URL`: `https://n8n.novascript.com.br/`
- `N8N_PROXY_HOPS`: `1`
- `N8N_SECURE_COOKIE`: `true`
- `N8N_ENCRYPTION_KEY`: chave longa, aleatória e exclusiva da instalação
- `OLLAMA_MODEL`: `qwen3:4b-instruct`

Configurações de memória do Ollama:

- `OLLAMA_KEEP_ALIVE=5m`
- `OLLAMA_NUM_PARALLEL=1`
- `OLLAMA_MAX_LOADED_MODELS=1`

`N8N_BIND_ADDRESS`, `N8N_HOST_PORT`, `OLLAMA_BIND_ADDRESS` e `OLLAMA_HOST_PORT` são opcionais. Os valores seguros para a VPS são `127.0.0.1`, `5679`, `127.0.0.1` e `11435`, respectivamente.

Não coloque no repositório: `N8N_ENCRYPTION_KEY`, tokens do LinkedIn, client secret do LinkedIn, chaves de API e credenciais do n8n. Esses valores devem ser configurados somente no `.env` da VPS ou no cofre de segredos do CI/CD.

## Segredos do CI/CD

Se o deploy for feito por GitHub Actions via SSH, configure no ambiente `production` do repositório:

- `VPS_HOST`: IP ou hostname da VPS
- `VPS_USER`: usuário de deploy, sem usar root se possível
- `VPS_SSH_PRIVATE_KEY`: chave privada SSH da automação
- `VPS_SSH_PORT`: opcional; padrão `22`
- `VPS_DEPLOY_PATH`: diretório do projeto na VPS, por exemplo `/opt/n8n`
- `VPS_KNOWN_HOSTS`: recomendado, para validar a identidade do servidor
- `N8N_ENCRYPTION_KEY`: segredo exclusivo da instalação

As variáveis normais de aplicação (`N8N_HOST`, `N8N_PROTOCOL`, `WEBHOOK_URL`, `OLLAMA_MODEL` e limites do Ollama) podem ficar em um `.env` gerenciado diretamente na VPS. Elas não precisam ser segredos de CI/CD. Os tokens e credenciais do LinkedIn também não precisam ser variáveis do pipeline: devem ser cadastrados no n8n depois do primeiro acesso ou migrados junto com o volume persistente `n8n_data`.

## Atualização

Depois de atualizar o repositório na VPS:

```bash
docker compose up -d
docker compose ps
docker compose logs --tail=100 n8n
```

O serviço `ollama-model` baixa automaticamente o modelo definido em `OLLAMA_MODEL`. O entrypoint do n8n importa os fluxos somente quando os arquivos foram alterados.
