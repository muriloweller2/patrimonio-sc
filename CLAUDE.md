# patrimonio-sc — Controle Patrimonial Santa Casa

App PWA novo para controle de patrimônio do hospital Irmandade Santa Casa de Presidente Venceslau.

## Regras para o Claude Code

1. Responda sempre em português.
2. Leia `C:\Users\muril\Downloads\CLAUDE.md` (spec completa) antes de qualquer etapa nova.
3. Nunca altere o projeto antigo em `C:\Users\muril\app patrimônio`.
4. Nunca apague dados da planilha ou Drive sem confirmar.
5. Antes de mudar algo que já funciona, faça backup/versão.
6. Commit + push após cada etapa completa (quando git estiver configurado).

## Stack

- **Frontend:** PWA vanilla HTML/CSS/JS, sem build, hospedado no GitHub Pages
- **Backend:** Google Apps Script (clasp para deploy por linha de comando)
- **Banco:** Google Sheets (conta do setor de patrimônio)
- **Arquivos:** Google Drive (fotos, documentos, termos)
- **Offline:** Service Worker + IndexedDB (fila de envio manual)

## Etapas (seção 8 da spec)

| # | O que | Status |
|---|---|---|
| 1 | Planilha nova + importação | Em andamento |
| 2 | Login + consulta/busca/painel | - |
| 3 | Cadastros + incorporação com fotos | - |
| 4 | Leitura de plaquetas (câmera) | - |
| 5 | Levantamento rápido + rascunhos | - |
| 6 | Alteração, transferência, desincorporação | - |
| 7 | Retirada, termo, assinatura remota, retorno | - |
| 8 | Scanner de docs + editor de fotos | - |
| 9 | Inventário, Wareline, relatórios | - |
| 10 | Etiquetas, backup, ajustes finais | - |

## Padrões provisórios assumidos (seção 9 da spec)

- Backend: Apps Script + clasp
- Alterar número de patrimônio: **permitido**, exige justificativa
- Termo de transferência: **não gera termo**, só histórico
- Assinaturas na baixa: **não exige**, só motivo + documento
- Bem vai para FORA DO HOSPITAL: **assim que o usuário confirmar a saída**
- Perfis: **um só (administrador)** por enquanto
- Impressora etiquetas: **só plano B** (imagem/PDF 45×20 mm) até escolher modelo

## Arquivos de referência

Colocar em `referencia/`:
- `codigo_app_antigo.gs.txt` — backend do app antigo (só leitura)
- `Controle_Patrimonial.xlsx` — planilha antiga (para importação)
- `DESCRICAO_APP_ANTIGO.md` — descrição das telas do app antigo
- `foto_plaqueta_atual.jpg` — plaqueta prata (para testar leitor)
- `foto_plaqueta_antiga.jpg` — plaqueta branca antiga
- `logo_hospital.*` — logotipo (enviado depois pelo usuário)
