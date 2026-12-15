# Como configurar o patrimônio-sc do zero

Siga **na ordem**. Cada passo depende do anterior.

---

## Passo 1 — Instalar o clasp (uma vez só)

No terminal:
```
npm install -g @google/clasp
```
Se não tiver Node.js, baixe em https://nodejs.org (versão LTS).

---

## Passo 2 — Fazer login no Google com o clasp

```
clasp login
```
Vai abrir o navegador. Entre com a **conta do setor de patrimônio**.

---

## Passo 3 — Criar a planilha nova no Google Sheets

1. Acesse https://sheets.google.com com a conta do patrimônio.
2. Clique em **+ Blank** para criar uma planilha nova.
3. Dê o nome: **Patrimônio SC**.
4. Copie o ID da planilha (é o trecho longo na URL entre `/d/` e `/edit`). 1HE3-fPd6DDvvJ5XtTQp_SNPDJjM7T5RF1i2lZA5SvsM
   - Exemplo: `https://docs.google.com/spreadsheets/d/ESTE_AQUI/edit`

---

## Passo 4 — Criar o projeto Apps Script ligado à planilha

1. Na planilha, vá em **Extensões → Apps Script**.
2. O editor vai abrir. Copie o ID do projeto (fica na URL: `.../projects/ESTE_AQUI/edit`). 1keUUCQSwSHyD6ytLcX1TfirHRQ8OZ4sBvAjxpywK6NtSmiZiCuag8QQG
3. Feche o editor (o clasp vai enviar o código).

---

## Passo 5 — Ligar o clasp ao projeto

1. Abra a pasta `backend` do projeto:
   ```
   cd C:\Users\muril\patrimonio-sc\backend
   ```
2. Edite o arquivo `.clasp.json` e substitua `COLE_O_SCRIPT_ID_AQUI` pelo ID do passo 4.
3. Edite o arquivo `Codigo.gs` e substitua o valor de `SPREADSHEET_ID` pelo ID do passo 3:
   ```js
   const CONFIG = {
     SPREADSHEET_ID: 'SEU_ID_DA_PLANILHA_AQUI',
     ...
   ```

---

## Passo 6 — Enviar o código para o Apps Script

```
cd C:\Users\muril\patrimonio-sc\backend
clasp push
```
Responda **Y** se perguntar sobre .claspignore.

---

## Passo 7 — Criar as abas da planilha

1. Abra a planilha no Google Sheets.
2. Clique em **⚙️ Patrimônio SC → 1. Criar abas da planilha**.
3. Aguarde a mensagem de confirmação.

---

## Passo 8 — Adicionar seu e-mail como usuário autorizado

1. Na planilha, vá na aba **Usuarios**.
2. Na linha 2 (abaixo do cabeçalho), preencha:
   - `email`: seu e-mail do Google
   - `nome`: seu nome
   - `perfil`: `administrador` (tudo), `operador` (movimenta os bens) ou `consulta` (só vê)
   - `ativo`: `TRUE`

---

## Passo 9 — Implantar o Apps Script como Web App

1. No editor do Apps Script (Extensões → Apps Script):
2. Clique em **Implantar → Nova implantação**.
3. Tipo: **Aplicativo web**.
4. Executar como: **Eu (conta do patrimônio)**.
5. Acesso: **Qualquer pessoa**.
6. Clique em **Implantar** e copie a **URL do aplicativo web**.

---

## Passo 10 — Configurar o Google OAuth (para o login)

1. Acesse https://console.cloud.google.com.
2. Crie um projeto novo (ou use o mesmo do Apps Script).
3. Vá em **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth 2.0**.
4. Tipo: **Aplicativo web**.
5. Origens autorizadas: adicione a URL onde o app vai ser hospedado (ex.: `https://seu-usuario.github.io`).
6. URIs de redirecionamento autorizados: a mesma URL.
7. Copie o **Client ID** gerado.
8. Coloque também o Client ID na aba **Config** da planilha:
   - chave: `google_client_id` · valor: `seu-client-id`

---

## Passo 11 — Configurar o frontend

Edite o arquivo `frontend/js/config.js`:
```js
const APP_CONFIG = {
  BACKEND_URL: 'URL_DO_PASSO_9',
  GOOGLE_CLIENT_ID: 'CLIENT_ID_DO_PASSO_10',
  ...
};
```

---

## Passo 12 — Publicar no GitHub Pages

1. Crie um repositório no GitHub chamado `patrimonio-sc` (ou o nome que quiser).
2. Faça o push da pasta `frontend` como raiz do repositório.
3. No GitHub, vá em **Settings → Pages** e ative o Pages na branch `main`.
4. O app vai ficar em: `https://seu-usuario.github.io/patrimonio-sc/`

---

## Como atualizar o backend no futuro

Sempre que mudar o `Codigo.gs`, basta rodar:
```
cd C:\Users\muril\patrimonio-sc\backend
clasp push
clasp deploy --deploymentId SEU_DEPLOYMENT_ID
```

(O deployment ID aparece no editor do Apps Script em Implantar → Gerenciar implantações.)

---

## Próximos passos após a configuração

Depois que tudo estiver funcionando (você conseguir fazer login e ver a tela inicial), avise para seguirmos com a **Etapa 2: consulta e busca de bens**.
