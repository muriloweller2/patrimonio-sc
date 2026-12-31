# App de Patrimônio Hospitalar: especificação para o Claude Code

> **Versão 1.0, pronta para construir o app.**

## LEIA PRIMEIRO

**Quem escreveu este arquivo:** o **Claude** (no chat do claude.ai), **junto com o usuário**, em uma longa conversa. Cada regra, tela e exemplo aqui **foi conversado e aprovado pelo usuário**, passo a passo: primeiro as funções, depois o visual, depois o app antigo (que o usuário já tem) para aproveitar o que funcionou. Quando este arquivo diz **"decisão do usuário"**, não mude. Quando diz **[A DECIDIR]** ou **[A CONFIRMAR]**, ainda não foi fechado.

**O que você (Claude Code) deve fazer:** **criar o app inteiro, seguindo este arquivo EM ORDEM**.
1. **Leia o arquivo todo**, do início ao fim, **antes de escrever qualquer código**.
2. Diga ao usuário, em português simples e em poucas linhas, **o que entendeu** que vai construir e **em quais etapas** (seção 8). Não faça um plano longo.
3. Siga as **etapas da seção 8, uma depois da outra**. Cada etapa usa as regras gerais (seção 3) e as funcionalidades (seção 5) indicadas.
4. Ao terminar cada etapa, diga **o que foi feito** e **como o usuário testa** (passos curtos), e **siga para a próxima**, **a menos que**: (a) precise de uma **ação ou resposta do usuário** (criar a planilha, entrar com a conta Google, dar permissão, enviar um arquivo); (b) apareça um item **[A DECIDIR]** sem padrão provisório (ver seção 9); ou (c) algo **não funcione** como descrito. Nesses casos, **pare e pergunte**.
5. O usuário vai **ajustar depois**. Prefira **entregar tudo funcionando de forma simples** a deixar partes perfeitas e incompletas.

**Arquivos de referência (o usuário vai colocar na pasta `referencia/` do projeto):**
- `referencia/codigo_app_antigo.gs.txt`: backend do app antigo (Apps Script). **Só leia**; as regras úteis já estão neste arquivo.
- `referencia/Controle_Patrimonial.xlsx`: planilha do app antigo, para a **importação** (5.15).
- `referencia/DESCRICAO_APP_ANTIGO.md`: descrição das telas, da fila e do termo do app antigo.
- `referencia/foto_plaqueta_atual.jpg` e `referencia/foto_plaqueta_antiga.jpg`: as duas plaquetas reais, para testar o leitor (5.1) e desenhar a etiqueta (5.18).
- `referencia/logo_hospital.*`: logotipo (o usuário envia depois), usado na etiqueta (5.18) e no cabeçalho do termo (5.7.1).
Se algum arquivo **não estiver na pasta**, avise o usuário e peça; **não invente**.

---

## 0. Como o Claude Code deve trabalhar neste projeto

O usuário **não sabe programar**. Por isso:

1. **Explique tudo em português simples**, sem jargão. Depois de cada etapa, diga em poucas linhas o que foi feito e **como o usuário pode testar**.
2. **Construa por etapas** (ver seção 8, e as regras de continuar ou parar em "Leia primeiro"). **Teste cada etapa** antes de passar para a seguinte.
3. **Nunca apague dados** da planilha ou do Drive sem avisar e pedir confirmação.
4. **Nunca altere a planilha antiga nem o app antigo.** Eles ficam intactos, só para consulta e como cópia de segurança.
5. Antes de mudar algo que já funciona, **faça uma cópia** (versão) do que será alterado.
6. Se houver dúvida sobre uma regra, **pergunte** em vez de supor.
7. Priorize **simplicidade**: telas com poucas informações, um botão principal por tela, nada que exija treinamento.

---

## 1. Visão geral

| Item | Definição |
|---|---|
| **Objetivo** | Gerir o patrimônio (bens) de um hospital: cadastrar, localizar, transferir, enviar para manutenção, dar baixa e conferir (inventário) |
| **Escala** | **Milhares de bens** |
| **Usuários** | Inicialmente **só uma pessoa**, mas **com login** desde o começo (preparado para mais usuários) |
| **Dispositivos** | **Celular Android (Chrome)**, usado no hospital, e **computador** para consulta e gestão |
| **Formato** | **Aplicativo web instalável (PWA)**: abre por link, instala na tela inicial, usa a câmera |
| **Dados** | **Google Sheets** (tabelas) + **Google Drive** (fotos, documentos, termos) |
| **Conta Google** | Uma conta **do próprio setor de patrimônio**, já criada. A planilha e o Drive ficam nela |
| **Backend** | **Novo** (planilha nova e projeto novo). O antigo continua intacto. Tecnologia **[A DECIDIR] com o Code**; preferência inicial: Apps Script, desde que atenda ao desempenho com milhares de bens |
| **Login** | Conta Google, liberada só para e-mails autorizados |

### Por que uma planilha nova
A planilha antiga mistura dados e visual (abas de consulta com fórmulas) e usa texto livre para localização. A nova guarda **só dados limpos**; toda a parte visual fica no app.

---

## 2. Glossário (use exatamente estes nomes nas telas)

- **Patrimônio**: número da **placa nova**. Tem **6 dígitos**, geralmente começando com `00`. Ex.: `001192`.
- **Plaqueta atual (prata):** placa metálica prateada de **4,5 cm de largura por 2 cm de altura**, com o **logotipo da Irmandade Santa Casa de Presidente Venceslau** (coração azul com as letras `ISC`) à esquerda e o nome **"Irmandade Sta. Casa de Presidente Venceslau"** embaixo; à direita, a palavra **`PATRIMÔNIO`**, o **código de barras** e o **número de 6 dígitos** impresso abaixo (ex.: `001733`). Esta é a placa do **Patrimônio**.
- **Plaqueta antiga (alternativa):** etiqueta **branca**, de papel ou adesivo, com o logotipo `SC` verde, os dizeres **`SANTA CASA / PRESIDENTE VENCESLAU`** e **`Desde 1944`**, o **código de barras** e o **número de 6 dígitos** (ex.: `000909`). Esta é a placa do **Patrimônio alternativo**. Muitas estão **sujas, descascando ou rasgadas**, e o leitor da câmera precisa conseguir lê-las mesmo assim.
- **Patrimônio alternativo**: número da **placa antiga**, que ainda existe em muitos equipamentos. Também tem 6 dígitos (com `00` na frente). **Opcional.**
- **Setor → Local**: o setor contém vários locais. Ex.: **Pronto Socorro** → Recepção, Triagem, Sala de medicação. **Administração** → Financeiro, Contabilidade, Faturamento, RH. O bem fica ligado a um **Local**, e o **Setor vem junto**.
- **Grupo → Subgrupo**: Ex.: **Equipamentos Hospitalares** → Monitor Multiparâmetro, Aparelho de Anestesia, Bisturi, Ventilador Pulmonar. **Móveis** → Cadeira, Mesa, Armário.
- **Estado de conservação**: `ÓTIMO`, `BOM`, `REGULAR`, `RUIM`, `PÉSSIMO`.
- **Status** do bem:
  - `RASCUNHO`: registro rápido ainda incompleto.
  - `ATIVO`: bem cadastrado e no hospital.
  - `FORA DO HOSPITAL`: retirado (ex.: manutenção externa).
  - `BAIXADO`: desincorporado.
- **Termo**: documento gerado pelo app e assinado pelas pessoas envolvidas.

> **IMPORTANTE:** na planilha antiga, "Situação" era o estado de conservação e "Status" era ATIVO. Mantenha a distinção: **Estado de conservação** e **Status**.

---

## 3. Regras gerais (valem para TODAS as telas)

### 3.1 Número de patrimônio
1. Aceita **somente 6 dígitos numéricos**. Se vier diferente, avise na hora.
2. Deve ser **único**, considerando **os dois campos** (patrimônio e alternativo). Ao escanear, procure o número **nos dois**.
3. O alternativo **não pode ser igual** ao principal do mesmo bem.
4. **Número de bem baixado não pode ser reutilizado.**
5. Se um número já existe, avise na hora e mostre o bem existente. **Nunca duplique.**

### 3.1.1 Busca por número enquanto digita
Vale para **toda busca por número** (busca geral, transferência, retirada, inventário, etc.) e para os **dois campos** (patrimônio e alternativo).

**Ideia:** os 6 dígitos quase sempre começam com `00`. Na prática, o que identifica o bem são os **4 últimos dígitos**. A busca deve funcionar por eles, **sugerir resultados a cada dígito digitado** e achar os dígitos **no começo, no meio ou no fim**, com prioridade para o começo.

**Regras:**
1. O usuário pode digitar **os 6 dígitos** ou **só os 4 últimos**. Ex.: `1234` encontra `001234`.
2. **A busca mostra resultados enquanto digita**, sem apertar nada.
3. **Enquanto o que foi digitado for só `0` ou `00`, não mostrar nada.** Esse começo é igual para quase todos os bens e não ajuda.
4. **Texto que começa com `00`** (ex.: `001`) é tratado como **o início do número completo de 6 dígitos**. A partir do **terceiro dígito** já mostrar sugestões.
5. **Texto que não começa com `00`** (ex.: `12`, `23`, `1234`) é procurado **nos 4 últimos dígitos**, com esta **ordem de prioridade**:
   1. **Começo:** os 4 últimos dígitos **começam** com o que foi digitado.
   2. **Meio:** o que foi digitado aparece **no meio** dos 4 últimos dígitos.
   3. **Fim:** os 4 últimos dígitos **terminam** com o que foi digitado.
   - Dentro de cada grupo, ordenar em **ordem numérica crescente**.
   - Se um número se encaixa em mais de um grupo, vale o **melhor** (começo antes de meio, meio antes de fim).
   - Se o usuário digitar os 4 dígitos completos, o número **exato** vem sempre em primeiro.
6. Se **nenhum** número combinar, mostrar **"Nenhum patrimônio encontrado"** (e, em telas de cadastro, oferecer cadastrar).
7. **Destacar** na lista os dígitos que coincidem com o que foi digitado.
8. Cada resultado mostra: **número, descrição, local** e miniatura da foto.
9. Para ficar rápido com milhares de bens: mostrar os **20 primeiros** resultados e carregar mais ao rolar a lista.

**Exemplo:** o usuário digita `23`. A lista vem nesta ordem:
- **Começo:** `002354` · Cadeira · Pronto Socorro · Triagem
- **Meio:** `001234` · Monitor multiparâmetro · UTI Adulto
- **Meio:** `001237` · Mesa · Administração · RH
- **Fim:** `004823` · Ar-condicionado split · Pronto Socorro · Recepção

**Exemplo 2:** o usuário digita `001`. Lista os números de 6 dígitos que **começam com `001`** (`001192`, `001200`, `001234`...), sem buscar no meio nem no fim.

### 3.2 Campos de cadastro com busca e botão "+"
Vale para **Setor, Local, Grupo, Subgrupo, Empresa de manutenção, Responsável do financeiro, Transportadora** e qualquer outro cadastro.

**Passo a passo:**
1. O usuário toca no campo e **começa a digitar**. Ex.: no Subgrupo, digita `cadei`.
2. A lista mostra na hora o que combina, ignorando maiúsculas e acentos. Ex.: `Cadeira · Móveis`.
3. Um toque seleciona.
4. Se **nada combinar**, a lista mostra no final: **`+ Adicionar "cadei" como novo subgrupo`**.
5. O usuário toca, ajusta o nome e salva. O item é criado **dentro do grupo já escolhido** e já fica selecionado. **O usuário nunca sai da tela em que está** e não perde o que já preencheu.

**Regras:**
- **Aviso de parecido:** se tentar criar `Cadeiras` e já existir `Cadeira`, perguntar "Já existe Cadeira, quer usar esse?" **antes** de criar.
- **Elo obrigatório (decisão do usuário, 15/12/2026):** todo subgrupo pertence a um grupo e todo local a um setor; não se salva sem o pai. Com o grupo/setor escolhido, a lista do filho mostra **só o que é dele**. Os soltos não aparecem nas buscas e são vinculados em Cadastros. O mesmo nome pode existir em pais diferentes. Mudou o pai, os bens acompanham.
- **Subgrupo sem grupo escolhido:** a busca procura em **todos os grupos**. Ao tocar em `Cadeira · Móveis`, **preenche grupo e subgrupo juntos**. O mesmo vale para **Local → Setor**.
- Funciona **sem internet**: a lista fica no celular, e o que for criado sobe depois.
- Uma tela separada de **Cadastros** permite renomear, juntar duplicados e desativar. **Não se apaga** item em uso por algum bem.

### 3.3 Salvamento, internet instável e duplicidade
**DECISÃO DO USUÁRIO (21/12/2026, substitui o envio manual): o envio dos bens é AUTOMÁTICO.**
1. Ao tocar em **Salvar**, o registro fica guardado no celular (fila em IndexedDB), já vale na tela e **sobe sozinho** cerca de 7 segundos depois. Nesse tempo aparece **Desfazer**: cadastro reabre para corrigir; as outras operações saem da fila.
2. A tela **Pendências** só chama a atenção quando algo não subiu: sem internet, recusado pela planilha, desfeito ou demorando. Falha passageira tenta de novo sozinha; recusa por regra fica como `erro`, com o motivo.
3. Registros do mesmo bem sobem na ordem em que foram feitos: se um está preso, os seguintes dele esperam.
4. Cada registro tem **ID único** gerado no celular. Se o mesmo registro chegar duas vezes, o backend **ignora a repetição**.
5. **Opção em Ajustes:** enviar só no Wi-Fi.
6. **Botão Sincronizar:** envia o que falta, confere os registros da planilha entre si (`conferirDados`), baixa tudo e mostra "App e planilha iguais ✓" ou a lista de divergências. Acerta sozinho só o que não deixa dúvida; o resto o administrador decide (`resolverDivergencia`).
7. **Ordem:** último registro em cima em Retiradas, Desincorporações, Doações e Movimentações (app e planilha). A aba Bens fica por setor → local → número; no app, a lista de bens tem "Mais recentes" ou "A a Z".
8. As abas automáticas **Consulta** e **Por setor** foram retiradas (21/12/2026).

**Aprendizados da fila do app antigo (manter):**
- A fila fica no celular em **IndexedDB** (funciona sem internet) e cada item guarda: `id` (UUID), `action`, `quando` (data/hora feita no celular), `estado` (`pendente` ou `erro`), `erro` (texto), dados do bem e **fotos/documentos ainda não enviados**.
- Item recusado fica como `erro`, com o motivo, e tem **"Tentar de novo"** (um ou todos os recusados).
- O usuário pode **cancelar** um item da fila. Se houver operações posteriores do mesmo bem, avisar e cancelar todas juntas.
- Se a incorporação **ainda está na fila** e o usuário a corrige, **corrigir o próprio item da fila** em vez de criar uma alteração separada.
- A fila mostra os itens **agrupados por dia** (dias passados em destaque), com tipo, resumo, horário e status.
- Indicador de status no topo: verde (tudo enviado), amarelo (pendente), vermelho (erro), pulsando (enviando).
- Mostrar **progresso do envio** de fotos e PDFs (o app antigo não mostrava e estourava o limite de 90 s em pacotes grandes). Enviar **um arquivo por vez**, com nova tentativa.

**Nota:** o usuário já havia **removido o envio automático** do app antigo. Não reintroduzir. Se no futuro quiser, pode virar uma opção em Ajustes (desligada por padrão).

### 3.3.1 Data do registro (data retroativa)
Nas telas de incorporação, transferência, retirada e desincorporação existe o campo **Data**, que **por padrão é hoje**. Ao tocar, abre um calendário para escolher uma **data anterior** (para registrar depois algo que já aconteceu). Quando não é hoje, o botão fica em **amarelo**. Guardar a data escolhida **e** a hora real do registro. A data escolhida e a localização **permanecem** para o próximo bem da mesma sequência.

### 3.4 Histórico
Toda alteração grava: **o que mudou (valor antigo e novo), quem fez, dia e hora.** O histórico de cada bem reúne incorporação, alterações, transferências, retiradas, retornos, inventários e baixa.

### 3.5 Fotos
- **Quantas forem necessárias** por bem, com **legenda** opcional (ex.: "Arco", "Mesa", "Computador" para um tomógrafo).
- **Editor** de marcações (ver 5.11).
- **A foto original nunca é sobrescrita**: a versão editada é guardada à parte.

### 3.6 Câmera e leitura (ver 5.1)
Leitura **automática**, sem apertar botão, com zoom, lanterna e foco. Botão de foto como reserva.

---

## 4. Dados (abas da planilha nova)

> Toda aba tem: `id` (único), `criado_em` (data e hora), `criado_por` (e-mail do usuário).

| Aba | Campos principais |
|---|---|
| **Bens** | id, patrimonio, patrimonio_alternativo, descricao, grupo_id, subgrupo_id, setor_id, local_id, estado_conservacao, status, marca, modelo, numero_serie, valor, observacoes, lancado_wareline, pasta_drive |
| **Fotos** | id, bem_id, link_original, link_editada, legenda, ordem |
| **Documentos** | id, bem_id, tipo (nota fiscal, termo de doação, termo assinado, outro), link, paginas |
| **Movimentacoes** | id, bem_id, tipo (INCORPORACAO, ALTERACAO, TRANSFERENCIA, RETIRADA, RETORNO, BAIXA, INVENTARIO), detalhes (valor antigo e novo), data_hora, usuario |
| **Setores** | id, nome, ativo |
| **Locais** | id, setor_id, nome, ativo |
| **Grupos** | id, nome, ativo |
| **Subgrupos** | id, grupo_id, nome, ativo |
| **Empresas** | id, nome, cnpj, telefone, ativo |
| **Transportadoras** | id, nome, telefone, ativo |
| **ResponsaveisFinanceiro** | id, nome, cargo, ativo |
| **Retiradas** | id, codigo, destino_empresa_id, motivo, previsao_retorno, retirado_por_nome, retirado_por_documento, transportadora_id, status, link_termo, pasta_drive |
| **RetiradaItens** | id, retirada_id, bem_id, retornou_em |
| **Assinaturas** | id, termo_tipo, termo_id, papel (retirante, financeiro, hospital), nome, documento, assinado_em, link_unico, expira_em, usado |
| **Inventarios** | id, nome, escopo, inicio, fim, status, totais |
| **InventarioItens** | id, inventario_id, bem_id, patrimonio_lido, resultado, local_esperado_id, local_encontrado_id, data_hora, usuario, observacao |
| **Usuarios** | email, nome, perfil, ativo |
| **Componentes** | id, bem_id, nome (ex.: `Mesa`, `Arco`, `Estabilizador`), observacao |
| **Etiquetas** | id, bem_id, componente_id (opcional), copias, impresso_em, impresso_por, tamanho, impressora |
| **Config** | chave, valor |

**Observações:**
- `lancado_wareline` é um marcador (sim/não) herdado do app antigo, usado para saber o que já foi replicado em outro sistema do hospital. Mantenha como **filtro**: "Pendentes de lançar no Wareline".
- Setor e local ligados por **id**, nunca por texto. Renomear um setor **não pode quebrar** os bens.
- Bem baixado **permanece na aba Bens** com status `BAIXADO` (simplifica busca e histórico).

---

## 5. Funcionalidades, passo a passo

### 5.1 Leitura de plaqueta pela câmera

**Objetivo:** identificar o número da plaqueta **sozinho**, apenas apontando a câmera, **sem errar**.

**Fluxo:**
1. A câmera abre com uma moldura no centro e o texto "Aponte para a plaqueta".
2. O app tenta **primeiro o código de barras**. Se não conseguir, tenta **ler os 6 dígitos impressos**.
3. **Regra anti-erro:** só aceita o número depois de ler **o mesmo valor em vários quadros seguidos** e de ele ter **exatamente 6 dígitos**.
4. Leitura confirmada: vibração curta e aviso (ex.: `001192 lido`).
5. Se a leitura estiver incerta, mostra o número lido para o usuário **confirmar com um toque**. **Nunca grava um número duvidoso.**
6. **Reserva:** botão de foto. O app tira foto em **resolução máxima** e tenta ler a partir dela.
7. **Último recurso:** digitar o número.

**Controles obrigatórios:** zoom, lanterna (para lugares escuros), foco por toque.

**Orientação técnica (Android/Chrome):** usar a leitura de código de barras nativa do navegador com alternativa em biblioteca; leitura de dígitos por reconhecimento de texto; controles de zoom, lanterna e foco pela própria câmera do navegador; captura em resolução máxima. O Code pode propor alternativas, **mas os critérios abaixo devem ser cumpridos**.

**Detalhes técnicos que funcionaram no app antigo (reaproveitar):**
- `BarcodeDetector` nativo do Chrome Android (rápido, usa a GPU). **Fallback** de leitura dos números impressos com **Tesseract.js** quando o código de barras não é lido em **3 segundos**; arquivos do OCR guardados no próprio app (~7 MB, em cache depois do primeiro uso).
- Câmera traseira, resolução ideal **2560×1440**. **Zoom inicial 2×**, com botão para alternar 1×, 2×, 3× e 5×, **pinça com dois dedos**, **toque para focar**, **lanterna** e troca entre lentes traseiras (incluindo a macro).
- **Confirmação:** aceita só **6 dígitos exatos**. O mesmo número deve aparecer **3 vezes seguidas** (código de barras) ou **2 leituras seguidas** (OCR). Em paralelo, a cada ~1,2 s tira uma foto em alta resolução (até 4096 px) e analisa recortes; se dois recortes concordarem, aceita.
- **OCR é menos confiável:** mostrar o aviso amarelo **"Lido pelo número impresso: 001192. Confira!"** e exigir confirmação com um toque.
- Reflexo ou pouca luz: aplicar filtro cinza com contraste forte como plano alternativo. Códigos que não tenham 6 dígitos são ignorados.
- **v91, número impresso (`js/leitor-numero.js`):** acha a fileira de dígitos, endireita, lê várias versões da imagem e vota. O Tesseract acerta com "confiança 0" em plaqueta suja, por isso a repetição conta. O botão 📷 analisa a foto do sensor **e** o quadro do vídeo; leitura fraca sempre pede confirmação. Atenção: a foto (4:3) mostra mais que o vídeo (16:9), ver `_camMolduraNaFoto`.
- **v95, leitura de longe (pedido do usuário, 31/12/2026):** sem botão HD, a câmera abre **sempre na maior resolução**; barra de zoom + atalhos + `Auto` (localiza o número com `lnLocalizar` e aproxima sozinho; mexer no zoom à mão desliga o Auto até reabrir). Número miúdo: 6 quadros alinhados e somados (`lnEmpilhar`). Em simulação lê dígitos a partir de ~9 px de altura (antes ~14 a 18). Não reduzir a imagem antes de ler: é o que mais tira alcance. A distância real depende da lente (estimativa: ~1 m sem teleobjetiva); **5 m não está garantido** e falta medir no celular.
- **v96, contorno da plaqueta (pedido do usuário, 31/12/2026):** `js/mira-placa.js` desenha dentro da mira o contorno da placa, como no scanner de documentos: amarelo enquanto procura ler, verde com o número lido. É só visual, não decide a leitura. Não acha placa sobre grade listrada; em texto impresso pode contornar por engano. Celular do usuário: Samsung A54 (sem teleobjetiva). O usuário não quis a etiqueta grande.
- **v97, leitura mais rápida (pedido do usuário, 31/12/2026):** com o número na mira, a leitura começa 0,4 s depois e repete sem espera; quando várias versões da mesma imagem concordam (`seguro`), basta **uma** leitura para pedir a confirmação. Botão **Ler de longe**: abre a câmera do celular (zoom e tratamento melhores que os do navegador), procura o número na foto sem reduzi-la e mostra a plaqueta ampliada para conferir. No topo da câmera aparecem a lente e a resolução, para diagnóstico.
- O usuário usa **Android**, mas o app deve continuar funcionando (só com OCR) em outros aparelhos.

**Amostras reais para testar o leitor** (o usuário mandou fotos, que o Code deve pedir de novo se precisar):
- **Plaqueta atual (prata)** `001733`: metal com brilho; o **reflexo** pode atrapalhar a leitura. Testar com a câmera em ângulos diferentes e com a lanterna ligada e desligada.
- **Plaqueta antiga (branca)** `000909`: **suja, descascando e com a ponta rasgada**, e o código de barras com **manchas** por cima. É o **caso difícil**: o leitor deve ler o código ou, se falhar, o número impresso (OCR), sempre pedindo confirmação.
- **Formato do código de barras:** pelas fotos **não dá para ter certeza** (pode ser Code 128 ou Code 39). **O Code deve descobrir lendo as plaquetas reais**, pois o `BarcodeDetector` informa o formato lido, e **anotar o formato aqui no arquivo**. A etiqueta impressa pelo app (5.18) deve usar **o mesmo formato**.

**Critérios para considerar pronto:**
- Ler 20 plaquetas seguidas (código de barras), sem tocar na tela, com todas corretas.
- Ler a plaqueta **prata** e a **antiga rasgada** das amostras acima.
- Ler plaquetas só pelos números impressos, em luz fraca com lanterna.
- Leitura de um número repetido reconhece o bem existente, sem duplicar.

---

### 5.2 Cadastros (Setores, Locais, Grupos, Subgrupos, Empresas, Transportadoras, Responsáveis do financeiro)

**Dois jeitos de cadastrar:**
1. **Dentro de qualquer tela**, com o campo de busca e o botão "+" (regra 3.2).
2. Pela tela **Cadastros**, onde se vê a lista completa, **renomeia, junta duplicados e desativa**.

**Exemplo (Setor e Local):**
- Setor: `Pronto Socorro`. Locais: `Recepção`, `Triagem`, `Sala de medicação`.
- Ao cadastrar um bem em `Triagem`, o app mostra `Pronto Socorro · Triagem` e grava os dois ids.

**Regras:** nome único dentro do mesmo pai (não repetir `Triagem` no mesmo setor); não apagar item em uso.

---

### 5.3 Incorporação (cadastrar um bem novo)

**Quando usar:** o bem está no hospital e ainda não está no sistema, e o usuário quer cadastrá-lo completo.

**Campos e obrigatoriedade:**

| Campo | Obrigatório? | Observação |
|---|---|---|
| **Patrimônio** (6 dígitos) | **Sim** | Leitura pela câmera, ou digitado |
| Patrimônio alternativo | Não | Só se o bem tiver placa antiga |
| **Descrição** | **Sim** | Ex.: `Ar-condicionado split 12.000 BTU` |
| **Grupo** e **Subgrupo** | **Sim** | Com busca e "+" |
| **Setor** e **Local** | **Sim** | Com busca e "+" |
| **Estado de conservação** | **Sim** | `ÓTIMO` `BOM` `REGULAR` `RUIM` `PÉSSIMO` (botões) |
| **Fotos** | Não (decisão do usuário, 10/12/2026) | Quantas precisar, com legenda |
| Marca, modelo, nº de série, valor, observações | Não | |
| Documentos (nota fiscal, termo de doação) | Não | Scanner de documentos (5.12) |
| Status | **Não aparece na tela** | Todo bem novo nasce `ATIVO` |

**Passo a passo:**
1. Usuário toca em **Incorporar**.
2. A câmera abre para ler a plaqueta. Ao confirmar, o número entra no campo Patrimônio. Se houver placa antiga, o usuário escaneia também no campo alternativo.
3. Preenche descrição, grupo/subgrupo e setor/local usando a busca (e o "+" quando não existir).
4. Escolhe o estado de conservação com um toque.
5. Tira as fotos (câmera nativa do celular para melhor qualidade), dá legenda se quiser e, se precisar, edita.
6. Anexa documentos, se houver.
7. Toca em **Salvar bem**.

**O que o backend faz ao salvar:**
- Valida as regras 3.1.
- Cria a linha em **Bens** com status `ATIVO`.
- Cria a pasta do bem no Drive: `Bens/001192 - Ar-condicionado split/` com subpastas `fotos` e `documentos`.
- Grava a linha em **Fotos**, **Documentos** e **Movimentacoes** (tipo `INCORPORACAO`).

**Exemplo completo:**
- Patrimônio `001192`, alternativo vazio, descrição `Ar-condicionado split`, grupo `Ar Condicionado`, subgrupo `Split`, setor `Pronto Socorro`, local `Triagem`, estado `BOM`, 3 fotos.

**Erros que a tela deve tratar:** número com menos de 6 dígitos; número já existente (mostrar o bem); campo obrigatório vazio (destacar o campo, **sem apagar o que foi preenchido**).

---

### 5.4 Levantamento rápido (rascunho)

**Quando usar:** o usuário chega a uma sala com muitos bens (cadeira, mesa, computador, estante, monitor, ar-condicionado) e quer registrar rápido para completar depois.

**Conceito:** tirar **foto + número da plaqueta**, tocar em um **botão rápido** para classificar, e seguir. O registro fica com status **`RASCUNHO`**. Os campos obrigatórios da incorporação **não valem** para rascunho.

**Passo a passo:**
1. Usuário toca em **Levantamento** e escolhe **uma vez** o **Setor e Local** (ex.: `Pronto Socorro · Triagem`). Tudo o que registrar depois fica nesse local.
2. Para cada bem:
   1. A câmera lê a plaqueta sozinha (e a placa antiga, se houver).
   2. Tira uma ou mais fotos.
   3. Toca em um **botão rápido de subgrupo** (ex.: `Cadeira`), que já define **Móveis · Cadeira**. Botões: os subgrupos mais usados, reordenados automaticamente pelo uso, mais `Outro`, que abre a busca com "+".
   4. Toca em **Salvar e próximo**.
3. **DECISÃO DO USUÁRIO (22/12/2026):** o rascunho fica **só no celular**, na tela Rascunhos. Não vai para a planilha nem aparece nas buscas (app e planilha) até **Finalizar cadastro**; aí sobe já como `ATIVO`. O card Rascunhos da tela inicial tem ondinhas em volta do número enquanto houver algum.
   - **Mudança aprovada pelo usuário em 30/12/2026 (v92):** o rascunho continua fora da aba Bens e das buscas, mas tem **cópia no Google** (aba oculta `RascunhosCopia` + arquivo particular em `Rascunhos (cópia)` no Drive), por conta. Se o navegador for limpo, ele volta sozinho; aparece também nos outros aparelhos da mesma conta. A cópia só é apagada depois que o bem chega à planilha ou o rascunho é apagado no app. Código em `js/rascunhos.js`.

**Mínimo para salvar um rascunho:** **número, foto, subgrupo OU descrição** (o número não é exigido: bem sem placa fica como "Sem Nº de Patrimônio" em Rascunhos e recebe o número depois; ao finalizar, informar o número ou marcar "Sem Nº de Patrimônio", com ao menos uma foto). **Bem ativo Sem Nº de Patrimônio:** a célula fica vazia na planilha; o número entra depois em Alterar; não pode ser desincorporado sem número; no inventário é conferido pelo botão "Encontrei". Nunca perder o que foi visto.

**Completar depois ("Rascunhos"):**
1. Tela **Rascunhos** lista por local, com contagem. Ex.: `Triagem · 7 rascunhos`.
2. Abrir um rascunho, completar o que falta (descrição, estado, marca etc.).
3. Tocar em **Finalizar cadastro**. **Só nesse momento os campos obrigatórios passam a valer** (5.3). O status vira `ATIVO`.
4. **Completar em lote:** filtrar por subgrupo (ex.: "todas as cadeiras"), selecionar vários e aplicar o mesmo grupo/estado/descrição.

**Regras:**
- Rascunhos **não entram** nas contagens oficiais nem nos relatórios, e aparecem separados no inventário.
- Depois de finalizado, o bem continua **editável** (5.5), com histórico.
- Se escanear uma plaqueta já existente, **avisar na hora** e não criar outra.

---

### 5.5 Alteração de bem

1. Buscar o bem (câmera, busca ou lista) e tocar em **Editar**.
2. Alterar qualquer dado (descrição, grupo, estado, marca etc.).
3. Salvar. O histórico grava **valor antigo → valor novo, quem e quando**.

**Regras:**
- Alterar o **número de patrimônio** exige justificativa e validação 3.1. **[A DECIDIR]** se isso será permitido.
- Mudar setor/local por aqui **não é permitido**: use **Transferência** (5.6), para ficar registrado.
- Fotos podem ser adicionadas, editadas e reordenadas. A original é preservada.

---

### 5.6 Transferência de bem

**Quando usar:** o bem mudou de local ou setor dentro do hospital.

**Passo a passo:**
1. Tocar em **Transferir**.
2. Escanear a plaqueta (ou buscar) um ou mais bens.
3. Escolher o **Local de destino** (busca com "+"; o setor vem junto).
4. Informar o motivo (opcional) e salvar.

**Regras:**
- **Bloquear transferência para o mesmo local.**
- **Bloquear** bem `FORA DO HOSPITAL` ou `BAIXADO`.
- Grava origem, destino, quem e quando em **Movimentacoes** (tipo `TRANSFERENCIA`).
- Termo de transferência: **[A DECIDIR]**.

**Exemplo:** Monitor `001524`: `Pronto Socorro · Triagem` → `Administração · Financeiro`.

---

### 5.7 Retirada de bem para manutenção (saída do hospital)

**Quando usar:** o bem sai do hospital (conserto, assistência). **Quem busca nem sempre é a empresa que fará o serviço**: pode ser uma **transportadora**.

**Campos:**
- **Bens** (um ou vários no mesmo termo): escanear ou buscar.
- **Destino do bem**: empresa que fará o serviço (cadastro com "+").
- **Motivo:** botões `Conserto`, `Manutenção`, `Manutenção preventiva`, `Calibração`, `Outro`, mais um campo de detalhe (**obrigatório** em `Outro`).
- **Previsão de retorno:** botões `7 dias`, `15 dias`, `30 dias`, `Data` (calendário com datas futuras) e `Sem previsão`. Mostrar abaixo a **data calculada**.
- **Fotos na saída** (estado do bem ao sair).
- **Quem está retirando:** nome, **documento** e **transportadora** (opcional).

**Passo a passo:**
1. Tocar em **Retirar para manutenção**.
2. Adicionar os bens **um de cada vez** (**decisão do usuário**; não ler vários em sequência automática): toque em `+` ou `Escanear outro bem`, leia a plaqueta e o bem entra na lista. Ex.: `001524 Monitor` e `003104 CPU`.
3. Escolher o destino (ex.: `Informática Soluções`), motivo (`Conserto: não liga`) e previsão (`16/12/2026`).
4. Informar quem retira (nome, documento, transportadora se houver).
5. Opcional: fotografar o estado dos bens na saída.
6. Tocar em **Gerar termo**.
7. O termo é gerado e as **assinaturas** são coletadas (5.7.1).
8. Ao confirmar, os bens ficam com status **`FORA DO HOSPITAL`**.

**Regras:**
- Bem já fora do hospital **não pode ser retirado de novo**.
- Um **termo pode ter vários bens**.
- **Prazo colorido:** `No prazo` (verde), `Vence hoje` (amarelo), `Atrasado N dias` (vermelho).

#### 5.7.1 Assinatura do termo (no celular de cada pessoa)

> **DECISÃO DO USUÁRIO (08/12/2026), vale sobre o texto abaixo:** o **responsável do setor** e o **responsável do financeiro** recebem o termo por **WhatsApp** (botão no app abre o WhatsApp com a mensagem e o link prontos) e só dão **"De acordo"** ou **"Não concordo"** (com motivo) pelo link, sem assinar com o dedo. **Quem retira** e o **responsável pelo patrimônio** (o usuário, opcional) **assinam com o dedo no celular do usuário**. O WhatsApp de cada responsável fica guardado (Setores: `responsavel_nome`, `responsavel_whatsapp`; ResponsaveisFinanceiro: `whatsapp`). O bem fica `FORA DO HOSPITAL` **assim que a retirada é registrada**. Com todos de acordo e assinados, o servidor gera o **PDF** na pasta da retirada e o liga aos bens (Documentos, tipo `termo assinado`). O texto de abertura e encerramento pode ser **editado em cada termo**.
>
> **DECISÃO DO USUÁRIO (08/12/2026, ajuste):** no PDF só há **duas assinaturas** (quem retira, seja técnico, empresa ou transportadora, e o responsável pelo patrimônio). O "de acordo" do setor e do financeiro aparece num bloco separado, **"Ciência dos responsáveis"**. O PDF vai para a pasta da retirada **assim que as assinaturas ficam prontas** e é refeito quando todos respondem; o link fica em `Retiradas.link_termo`. As pessoas ficam na aba **Pessoas** (nome, cargo, WhatsApp, documento) e aparecem na busca enquanto se digita o nome; uma pessoa nova é cadastrada sozinha ao gerar o termo.

**Quem assina:**
1. **Quem retira** (pessoa, empresa ou transportadora).
2. **Um responsável do financeiro** (cadastrado em Responsáveis do financeiro).
3. O usuário que lançou a retirada **não assina**: é registrado pelo login.

**Fluxo:**
1. Após **Gerar termo**, o app cria um **link único** para cada assinante.
2. O usuário envia o link por **WhatsApp, e-mail ou outro app** (tela de compartilhar do Android).
3. A pessoa abre o link **no próprio celular, sem instalar nada e sem login**.
4. Vê o termo, **confirma nome e documento** e **assina com o dedo**.
5. O termo assinado é salvo em **PDF no Drive** e registrado na planilha.
6. No app do usuário, o termo mostra: `Aguardando assinatura do financeiro` → `Assinado por fulano em 05/12/2026 14:32`.

**Regras de segurança:**
- Link **de uso único**, com **validade (padrão: 48 horas)**, e que **não funciona de novo** após a assinatura.
- Registrar data, hora e dados do assinante.
- É um **registro simples de aceite** (controle interno). Validade jurídica formal (certificado digital) **[A DECIDIR]** com o hospital.
- O bem passa a `FORA DO HOSPITAL` **assim que o usuário registra a retirada** (decisão do usuário, 08/12/2026).

**Layout do termo (herdado do app antigo; manter igual, ajustando só as assinaturas):**
O PDF é gerado **no próprio celular** (funciona sem internet): cada página é desenhada em um canvas **A4 1240 × 1754 px (150 dpi)**, convertida em JPEG e empacotada em PDF. De cima para baixo:
1. **Cabeçalho:** imagem do hospital (arquivo com `cabecalho` no nome, guardado numa pasta do Drive), centralizada, no máx. 1000 × 210 px. Sem a imagem, avisar: *"Termo sem o cabeçalho: coloque a imagem 'cabecalho' na pasta de Retiradas do Drive"*.
2. **Título:** `TERMO DE RETIRADA DE PATRIMÔNIO` (negrito, centralizado).
3. **Código:** `Nº RET-aammdd-N` (cinza, centralizado). Ex.: `RET-261203-1`.
4. **Texto de abertura (fixo):** *"Para fins de ciência e controle patrimonial, informamos que o equipamento abaixo identificado foi retirado das dependências desta instituição para [motivo], encontrando-se temporariamente fora da instituição."* Para mais de um bem: *"os equipamentos abaixo identificados foram retirados"*.
5. **Tabela de bens:** `DESCRIÇÃO | MARCA/MODELO | Nº SÉRIE | SETOR | PATRIMÔNIO`, cabeçalho cinza claro. Se não couber, continua na página seguinte **repetindo o cabeçalho**.
6. **Dados:** `Motivo: [tipo] – [detalhe]` · `Destino (empresa): [nome] · CNPJ [número] · Tel. [número]` · `Data da retirada: dd/mm/aaaa` · `Previsão de retorno: dd/mm/aaaa` (ou `não informada`). **Novo:** `Retirado por: [nome], documento, transportadora (se houver)`.
7. **Texto de encerramento (fixo):** *"O presente comunicado tem como objetivo registrar a saída do equipamento e manter a instituição ciente de sua localização externa durante o período necessário para a realização dos serviços."*
8. **Assinaturas lado a lado**, cada uma com linha, nome e (quando houver) documento e a assinatura desenhada acima da linha: `RESPONSÁVEL PELA RETIRADA` e `RESPONSÁVEL DO FINANCEIRO`. **DECISÃO DO USUÁRIO:** a linha `RESPONSÁVEL PELO PATRIMÔNIO` é **opcional**. Em **Ajustes** há a chave `Incluir linha do responsável pelo patrimônio no termo` (`Sim` ou `Não`) e, ao gerar cada termo, o usuário pode ligar ou desligar nessa retirada. Quando ligada, o nome é **lembrado** depois da primeira vez, como no app antigo.
9. **Rodapé em todas as páginas:** `RET-aammdd-N · gerado em dd/mm/aaaa HH:MM · página N de N` (cinza, pequeno).

**Código da retirada:** `RET-aammdd-N`, em que `N` é a sequência do dia. **No app novo o `N` deve vir do servidor** (e não do celular) para não repetir entre aparelhos.

**Assinatura na tela:** janela em tela cheia, fundo branco, linha de base e o nome da pessoa escrito abaixo; botões **"Usar assinatura"** e **"Limpar"**; a imagem entra no PDF acima da linha.

**Pastas no Drive (por data):**
`Retiradas/2026/12/03-12-2026 · RET-261203-1 · Informática Soluções/` com o termo assinado e as fotos de saída.

**Exemplo de código do termo:** `RET-261203-1` (retirada nº 1 do dia 03/12/2026).

---

### 5.8 Retorno do bem

1. Abrir **Fora do hospital** (lista com prazos coloridos).
2. Escolher o bem (ou o termo inteiro) e tocar em **Registrar retorno**.
3. Informar a data, observações e, se quiser, **novas fotos** e **termo de retorno**.
4. Salvar. O bem volta a `ATIVO`. O retorno fica na mesma pasta do Drive da retirada.

**Regras:** retorno parcial permitido (voltou um dos dois bens do termo). O bem só volta para o **local de origem**, ou o usuário escolhe outro (**gera transferência**).

---

### 5.9 Desincorporação (baixa)

**Quando usar:** o bem sai definitivamente do patrimônio (descarte, doação, perda, sucata).

**Passo a passo:**
1. Buscar o bem e tocar em **Dar baixa**.
2. Informar o **motivo** (obrigatório) e anexar **documento** (termo, laudo; obrigatório).
3. Opcional: fotos.
4. Confirmar. O status vira **`BAIXADO`**.

**Regras:**
- **Bem baixado não pode ser transferido, retirado nem alterado.** Só consulta e histórico.
- **O número do patrimônio de um bem baixado não pode ser reutilizado.**
- Assinaturas na baixa (financeiro e outros): **[A DECIDIR]**.
- Pastas e documentos ficam na pasta do bem.

---

### 5.10 Inventário (conferência de bens)

**Objetivo:** conferir, setor por setor, se os bens cadastrados existem nos locais registrados, lendo as plaquetas com a câmera. O resultado precisa servir para **auditoria**.

> **Diferença para o levantamento (5.4):** o levantamento **cadastra bens novos**; o inventário **confere bens que já existem**.

**Iniciar:**
1. Tocar em **Novo inventário**.
2. Escolher o escopo: um **setor inteiro**, um ou mais **locais**, ou **todo o hospital**.
3. O app cria o inventário com nome automático (ex.: `Inventário · Pronto Socorro · 05/12/2026`), status `EM ANDAMENTO`, e carrega a **lista de bens esperados**.
4. Pode ser **pausado e retomado** em outro dia. Pode haver mais de um em andamento.

**Durante a conferência:**
- A câmera lê a plaqueta **sozinha**, sem botão (5.1). Aceita também o **alternativo** e digitação.
- Cada leitura dá retorno imediato (vibração e aviso) e mostra descrição e foto do bem.
- Cada leitura vira um **resultado**, guardado na hora no celular (fila de Pendências, ver 3.3), com usuário, data, hora e local:

| Resultado | Quando acontece | O que o app faz |
|---|---|---|
| **CONFERIDO** | Bem lido no local esperado | Marca como conferido |
| **FORA DO LUGAR** | Bem lido em local diferente do cadastrado | Oferece **Transferir agora** (gera transferência normal, marcada como originada no inventário) ou **Decidir depois** |
| **NÃO CADASTRADO** | Plaqueta que não existe no sistema | Oferece criar **rascunho** já no local do inventário |
| **JÁ CONFERIDO** | Leitura repetida | Só avisa, não duplica |
| **NÃO ENCONTRADO** | Esperado, mas não lido até o fim | Aparece no resumo para tratar |

- Bens `FORA DO HOSPITAL` aparecem em grupo próprio e **não contam como faltando**.
- Rascunhos do local aparecem separados ("Rascunhos a completar").
- Contador sempre visível: `esperados · conferidos · faltam`.
- Busca e filtro na lista dos que **faltam**.

**Encerrar:**
1. O app mostra o resumo: conferidos, fora do lugar, não cadastrados, não encontrados, fora do hospital.
2. Cada **não encontrado** pode receber um **motivo**: `emprestado`, `em outro setor`, `aguardando investigação`, `outro` (texto livre). Sem motivo, fica **pendente de investigação**.
3. Ao concluir, o inventário vira `CONCLUÍDO` e não aceita novas leituras, mas **pode ser reaberto** por usuário autorizado.
4. **Concluir NÃO apaga nem dá baixa em bens.** Só mudam as transferências que o usuário confirmou.

**Exemplo:** inventário de `Pronto Socorro · Triagem` com 40 bens esperados: 36 conferidos, 2 fora do lugar (transferidos na hora), 1 não cadastrado (virou rascunho), 1 não encontrado (motivo: `emprestado`).

**Funcionamento sem internet:** a lista esperada fica no celular, e as leituras sobem sozinhas quando a conexão voltar.

**Relatório:** por inventário, com resumo e listas (conferidos, fora do lugar, não encontrados com motivo, não cadastrados). Exportar em **PDF e planilha**. Comparar com inventários anteriores do mesmo setor.

**Critérios para considerar pronto:**
- Ler **20 plaquetas seguidas** sem tocar na tela, todas corretas.
- **Pausar e retomar** sem perder leituras.
- Fazer um inventário **sem internet** e sincronizar sem duplicar.
- **Transferir** um bem fora do lugar direto da tela do inventário, com histórico.
- Gerar o **PDF** de um setor com pelo menos **50 bens**.

---

### 5.11 Fotos e editor de imagem

**Fotos de um bem:**
- **Quantas forem necessárias** (ex.: tomógrafo: arco, mesa, computador, cada uma com legenda).
- Reordenar, apagar (só a foto, com confirmação) e trocar legenda.
- Para **melhor qualidade**, abrir a **câmera nativa do celular**; o app recebe a imagem.

**Editor de marcações:**
- **Texto** com **cor** e **tamanho** escolhidos.
- **Formas**: círculo, retângulo, linha e **seta**, com cor e espessura.
- **Recortar** e **desfazer**.
- **Concluir** salva a versão editada **sem sobrescrever a original**.

**Detalhes técnicos do app antigo (reaproveitar):**
- Duas formas de tirar foto: **câmera do app** (4K, flash real quando suportado, zoom 1/2/3/5× e pinça, toque para focar) ou **câmera nativa do celular** (melhor qualidade: HDR e modo noturno).
- Editor trabalha em **3200 px**; recorte com 4 cantos arrastáveis (proporções `Livre`, `1:1`, `4:3`, `3:4`), **rotação de 90°**, textos arrastáveis com **6 cores** e tamanho por controle deslizante.
- Foto final reduzida para **2560 px, JPEG 0,85** antes de ir para a fila.

**Exemplo:** foto do monitor `001524`, círculo vermelho no canto danificado e texto `Amassado aqui`, legenda `Lateral direita`.

---

### 5.12 Scanner de documentos

**Objetivo:** capturar documentos com imagem **perfeita**, **sozinho**, como a leitura de plaquetas.

**Fluxo:**
1. O app abre a câmera e escolhe o **tipo** (nota fiscal, termo de doação, termo assinado, outro).
2. **Detecta as bordas do documento** e mostra o contorno. Ao ficar **firme**, **captura automaticamente**.
3. **Endireita** a perspectiva e **recorta** a página.
4. Permite **ajuste manual** do recorte, **filtro** (cor ou preto e branco) e **mais páginas**.
5. Edição com as mesmas marcações do 5.11.
6. **Reserva:** botão de **foto** (se o reconhecimento estiver ruim), com lanterna e foco.
7. **Concluir** gera **um PDF** com todas as páginas e salva na pasta do bem (`Bens/001192 - .../documentos/`).

**Detalhes técnicos do app antigo (reaproveitar):**
- Detecção automática da folha, com **contorno verde** quando encontra a folha inteira. **Modo AUTO:** quando a folha fica parada por ~1 s e em foco, fotografa sozinho e **pula o ajuste de cantos** se a detecção foi boa.
- **Ajuste de cantos:** 4 círculos arrastáveis com **lupa** de aumento.
- **Modos de saída:** `Documento` (preto e branco de alto contraste), `Cinza` e `Original`. Girar 90°. Várias páginas em **um único PDF**.
- Resolução: foto até 4096 px; página final ~2480 px (~300 dpi), JPEG 0,88.
- **Marcações:** marca-texto amarelo, retângulo, círculo, seta e texto, com seleção por 8 pontos, desfazer, cor e espessura.
- **Problemas conhecidos a resolver:** o scanner ficava dentro da tela do formulário e era pesado (**abrir o scanner em tela própria**); folha cortando a borda ou muito pequena era rejeitada; reflexo atrapalhava a detecção; o realce forte fazia letras finas sumirem (**limitar a intensidade do realce**).

**Critérios:** capturar uma nota fiscal em A4 com a câmera, sem tocar no botão; recorte sem sobra de fundo; PDF legível.

---

### 5.13 Busca e filtros (celular)

- Uma busca única procura por **número (principal ou alternativo)**, **descrição**, **grupo**, **subgrupo**, **setor** e **local**.
- **Busca por número:** segue a regra **3.1.1** (4 últimos dígitos, sugestões enquanto digita, prioridade começo, meio e fim, nada com só `00`).
- **Escanear a plaqueta** também busca.
- **Filtros:** setor, local, grupo, subgrupo, estado de conservação, status, "pendentes de lançar no Wareline".
- **PDF ou Excel (22/12/2026):** a tela Bens gera o arquivo da lista filtrada; com setor ou local escolhido, a contagem separa por situação.
- A lista **é carregada uma vez** e filtrada **no próprio app**, para ser rápida com milhares de bens (nada de consultar a planilha a cada letra).
- Ordenar por **ordem alfabética**, por local ou por setor, **por data de cadastro** (o app antigo não tinha).
- Segmentado de status: `Ativos`, `Baixados`, `Todos`.
- **Ficha do bem:** fotos deslizáveis (toque amplia), selo de status (ativo, baixado, aguardando envio, fora do hospital com aviso de atraso), aviso amarelo se o bem foi achado pelo **número alternativo**, todos os dados, documentos e ações (`Alterar`, `Transferir`, `Retirar` ou `Registrar retorno`, `Dar baixa`). Bem baixado mostra `Abrir pasta no Drive`.
- **Atalhos por gesto** (mantidos do app antigo, mas sempre com **botões visíveis** também, pois o gesto não era descoberto): deslizar a linha para a direita mostra `Foto`, `Enviar/Compartilhar` e `Histórico`; para a esquerda mostra `Alterar`, `Transferir` e `Dar baixa`.
- Palavras digitadas podem aparecer **em qualquer ordem**; ignorar maiúsculas e acentos.

---

### 5.14 Painel no computador **[layout A CONFIRMAR]**

**Objetivo:** gestão confortável, em tela grande, com **leitura limpa**.

- Lateral com **árvore de setores e locais**, com a contagem de bens.
- Topo com **busca** e **filtros**.
- **Tabela** agrupável por **setor**, **local** ou **grupo**, em **ordem alfabética**, com colunas: patrimônio, descrição, local, estado (cor suave), status.
- Cartões de resumo: total de bens, fora do hospital, rascunhos, pendentes do Wareline.
- Abrir um bem mostra **fotos, histórico e documentos**.
- Exportar a lista filtrada para **planilha** e **PDF**.
- Tabela de **retiradas** com visões `Fora`, `Atrasados`, `Retornados` e `Todas`, com prazo calculado e botões `Termo` e `Voltou` em cada linha (já existia no app antigo).

### 5.17 Conferência por data (lançar no Wareline)
**Problema do app antigo:** o hospital replica cada movimentação em outro sistema (**Wareline**), mas o app não tinha como ver o que foi feito em cada dia. O usuário abria a planilha no computador.

**No app novo:**
1. Tela **"O que lançar no Wareline"**, com o filtro de **data** (hoje, ontem, intervalo).
2. Lista agrupada por tipo (incorporações, alterações, transferências, retiradas, baixas), cada item com o marcador `lançado no Wareline` (sim ou não), que o usuário marca com um toque.
3. Filtro `Pendentes de lançar` e contagem na tela inicial.
4. Exportar a lista do dia em PDF ou planilha para consulta no computador.

---

### 5.15 Importação dos bens atuais **[A CONFIRMAR com o usuário]**

1. Ler a planilha antiga e transformar para a estrutura nova (ex.: "Localização" em texto livre vira **Setor e Local ligados**).
2. **Relatório antes de gravar:** números repetidos, campos vazios, locais escritos de formas diferentes (`UTI`, `U.T.I.`, `Uti adulto`).
3. O usuário corrige ou aprova. **Só então os dados entram.**
4. A planilha antiga **não é alterada**. Testar primeiro com poucos bens.

### 5.16 Relatórios e backup **[A CONFIRMAR com o usuário]**

- **Relatórios:** por setor, grupo ou estado, em PDF e planilha, para auditorias.
- **Backup automático** periódico da planilha e das pastas, pois tudo depende da conta Google do patrimônio.

---

### 5.18 Impressão de etiquetas (impressora térmica)

**Quando é útil:** alguns bens são formados por **várias partes** e todas precisam da **mesma numeração**. Ex.: o **tomógrafo** tem a placa no **arco**, e o app imprime a **mesma numeração** para a **mesa** onde o paciente se deita, para o **estabilizador**, e assim por diante. Outro exemplo: **CPU** e **monitor** do mesmo conjunto. O usuário quer fazer isso **dentro do app**, **um bem por vez**.

**Conceito:** o bem tem **um único número de patrimônio** (ex.: `001192`) e pode ter **componentes** (partes), cada um com seu nome. Todas as etiquetas impressas levam **o mesmo número**; ler **qualquer uma** com a câmera abre **o mesmo bem**.

**Passo a passo:**
1. Abrir a ficha do bem e tocar em **Imprimir etiquetas**.
2. O app mostra a lista de **componentes** do bem. Toque em `+` para **adicionar um componente** (com busca e "+", como nos outros cadastros). Ex.: `Arco`, `Mesa`, `Estabilizador`, `Monitor do CPU`, `CPU`.
3. Para cada componente, escolher a **quantidade de cópias** (padrão: 1).
4. Mostrar a **prévia da etiqueta** (número, código de barras, nome do componente).
5. Tocar em **Imprimir**. A impressora térmica imprime todas.
6. Cada impressão é gravada na aba **Etiquetas** e aparece no **histórico** do bem (quem, quando, quantas cópias, qual componente).

**Etiqueta (decisões do usuário):**
- **Tamanho:** **45 mm de largura por 20 mm de altura**, o mesmo da plaqueta prata atual.
- **Somente preto e branco** (não precisa de cor).
- **Layout igual ao da plaqueta atual:** à **esquerda**, o **logotipo do hospital** (em preto e branco) e, embaixo dele, o nome **"Irmandade Sta. Casa de Presidente Venceslau"**; à **direita**, a palavra **`PATRIMÔNIO`**, o **código de barras** e o **número de 6 dígitos** abaixo, em negrito.
- **Nome do componente** (ex.: `Mesa`, `Arco`): em **letra pequena**, em uma linha própria, **só quando o bem tem componentes**. Se não couber, reduzir o tamanho do nome do hospital (nunca o do número nem o do código de barras).
- **Logotipo:** o **usuário fornece o arquivo** do logo. O Code deve pedi-lo, **converter para preto e branco** de alto contraste e guardar o arquivo no projeto.
- **Código de barras:** no **mesmo formato das plaquetas atuais** (ver a observação no 5.1; o Code identifica o formato). Altura mínima de **8 mm**, com **margem silenciosa** (espaço em branco) dos dois lados, e **traço mais largo possível** para o leitor do app (5.1) ler de forma automática, **mesmo com a etiqueta riscada ou suja**.
- **Resolução da impressora:** preferir **300 dpi**. Em 203 dpi o código de barras sai mais grosseiro, e o Code deve ajustar o tamanho do traço para ficar bem legível.
- **Material da etiqueta:** alertar o usuário de que a **etiqueta térmica comum (papel) desbota** com calor, luz e produtos de limpeza hospitalar. Para **equipamentos**, a recomendação é **impressora de transferência térmica (com ribbon)** e **etiqueta sintética (poliéster ou vinil)**, que resiste a limpeza e atrito. O Code deve **explicar essa diferença ao usuário** antes da compra da impressora.

**Reimpressão (segunda via):** permitida a qualquer momento (plaqueta danificada ou perdida), **sem criar bem novo**. Registrar como `REIMPRESSÃO` no histórico.

**Como conectar à impressora (Android):** o Code deve **pesquisar e propor a solução mais simples**, e **explicar ao usuário**, depois de saber o **modelo da impressora**. Alternativas a avaliar:
1. **Bluetooth direto do navegador** (Web Bluetooth): funciona só com impressoras **Bluetooth Low Energy** e com o protocolo da marca (muitas impressoras de etiqueta baratas usam Bluetooth clássico, que **não** funciona no navegador).
2. **USB** (Web USB), com cabo OTG no celular.
3. **Wi-Fi/rede**, se a impressora tiver.
4. **Compartilhar a etiqueta como imagem ou PDF** com o aplicativo oficial da impressora (plano B, sempre disponível, ainda que com mais toques).
5. Um **aplicativo instalado** no lugar de um app web, se o navegador não conseguir falar com a impressora (decisão maior: avisar o usuário antes).

**Informações já definidas pelo usuário:** a impressora pode ligar por **Bluetooth e por Wi-Fi**; a **marca e o modelo ainda não foram escolhidos** (o usuário ainda vai comprar ou decidir); etiqueta de **45 × 20 mm**, preto e branco.
**Antes de implementar a impressão:** o Code deve **ajudar o usuário a escolher o modelo** (pesquisar impressoras de etiqueta que aceitem **45 × 20 mm**, **Wi-Fi e Bluetooth**, **300 dpi** e transferência térmica, e que **funcionem com Android**), apresentando **2 ou 3 opções com preço e prós e contras**. **Não implemente a ligação direta** com a impressora antes de o modelo estar definido; construa o restante e deixe a tela pronta com o plano B (compartilhar a etiqueta como imagem ou PDF no tamanho exato 45 × 20 mm).
**Preferência de ligação:** **Wi-Fi** (mais estável para um app no navegador) e **Bluetooth** como alternativa.

**Critérios para considerar pronto:**
- Imprimir 5 etiquetas do mesmo bem (3 componentes diferentes) em menos de **1 minuto**.
- O leitor do app (5.1) **lê uma etiqueta impressa** na primeira tentativa, em luz normal.
- A reimpressão aparece no histórico do bem.

---

## 6. Visual e telas

**Princípios:** **telas simples**, **pouca informação**, **um botão principal por tela**, navegação fluida, textos curtos.

| Item | Definição |
|---|---|
| **Fonte** | **Inter**, números alinhados em tabelas; número de patrimônio em peso médio |
| **Cor principal** | Verde-azulado profundo `#0F6E56` (botão principal) |
| **Fundo (tema claro)** | **Mais branco** (quase branco, ex.: `#FAFAF9`), cartões brancos, bordas finas e discretas |
| **Tema** | **Claro e escuro, com opção em Ajustes:** `Automático` (segue o celular), `Claro` ou `Escuro` |
| **Botões por ação** | **Cores diferentes** para cada ação (ver abaixo) |
| **Estado: ÓTIMO** | Verde |
| **Estado: BOM** | Azul |
| **Estado: REGULAR** | Amarelo |
| **Estado: RUIM** | Laranja |
| **Estado: PÉSSIMO** | Vermelho |
| **Botão "+"** | Quadrado pequeno ao lado do campo, verde-claro |

**Referência do app antigo (o novo deve ser mais calmo, mas aproveitar o que funcionou):**
- Cor principal antiga `#1f4e5f` (topo, botão principal), destaque `#2bb39a`, fundo `#f4f6f7`, texto `#15232a`, texto suave `#5d6e75`, borda `#dde4e6`. Cores por ação: Incorporar verde `#1e9e6a`, Alterar azul `#2f6fdb`, Transferir roxo `#7a4fd0`, Desincorporar vermelho `#d9483b`, Retiradas laranja `#d9822b`, aviso `#e0a100`.
- **DECISÃO DO USUÁRIO:** o fundo deve ser **mais branco** do que o do app antigo, com **tema claro e escuro à escolha**, e os **botões mantêm cores diferentes por ação**: Incorporar (verde), Alterar (azul), Transferir (roxo), Retiradas (laranja), Desincorporar (vermelho). Usar **tons mais suaves** que os do app antigo, com contraste suficiente para leitura (texto do botão legível em ambos os temas). O **botão principal de cada tela** segue a cor da ação daquela tela. Estados de conservação mantêm as cores já definidas. O Code deve **definir as cores exatas dos dois temas** e **mostrar uma prévia ao usuário** antes de aplicar em todas as telas.
- Fonte do sistema (`system-ui`); texto 16 px; campo do nº de patrimônio 20 px em negrito; botão principal com **mínimo de 50 px** de altura (grande: 56 px); cartões com bordas de 16 px e campos com 10 px; sombra sutil; transições de 0,08 a 0,2 s.
- **Navegação:** no celular, barra de abas fixa na parte inferior; no computador (≥ 1000 px), menu lateral fixo de 220 px. Janelas (fichas, seletores) **sobem de baixo** no celular e ficam **centralizadas** no computador. **Modo escuro automático.**
- **Tela inicial do app antigo (referência):** saudação com a data, aviso em vermelho de retiradas atrasadas, botões grandes de ação, atalhos de cadastros com contagem, números do dia neste celular e totais da planilha.

**Telas de referência já desenhadas com o usuário:** Início, Escanear plaqueta, Detalhe do bem, Incorporar, Editor de foto, Scanner de documento, Retirar para manutenção, Termo e assinatura, Fora do hospital, Levantamento (versão com botões rápidos). **Reproduza a estrutura e a hierarquia delas.**

---

## 7. Login e segurança

**Tecnologia do app antigo (referência para o Code decidir):** PWA em HTML, CSS e JavaScript puro, sem framework e sem etapa de build; hospedado no **GitHub Pages**; **service worker** com cache de todos os arquivos (funciona offline); **IndexedDB** para a fila e o cache; backend em **Google Apps Script** (requisições `POST` com `Content-Type: text/plain` para evitar problema de CORS); a URL do script e o token ficavam **só no celular**, nunca no código. Publicação: GitHub Desktop (commit e push). **Dor conhecida:** toda mudança no Apps Script exige colar o código e criar uma **nova versão da implantação** manualmente. **O novo projeto deve tornar a atualização do backend simples** (ex.: implantação por linha de comando com `clasp`, ou outro backend), e **o Code deve explicar o processo passo a passo ao usuário**.
**Atenção:** o login com conta Google num app hospedado fora do Google exige cuidado (validar o token de identidade em cada pedido). O Code deve propor a solução mais simples e segura, e **explicar a escolha ao usuário** antes de implementar.

1. Login com **conta Google**, **somente e-mails autorizados** (aba Usuarios).
2. Todo registro guarda **quem** fez. Perfis futuros (ex.: administrador cria cadastros; operador não) **[A DECIDIR]**.
3. **Sem chave única compartilhada.** O backend valida a identidade em cada pedido.
4. Links de assinatura: uso único, validade, sem acesso a mais nada do app.
5. Não guardar CPF sem necessidade. Na retirada, guardar **nome e documento de quem retira** apenas quando necessário para o termo.

---

## 8. Ordem de construção (siga esta ordem; teste cada etapa)

| Etapa | O que construir | Pronto quando |
|---|---|---|
| **1** | Planilha nova (abas da seção 4) e **importação** dos bens atuais | Bens aparecem na planilha nova com relatório de problemas |
| **2** | **Login** e telas de **consulta** (busca, filtros, painel no computador) | Encontrar qualquer bem por número, descrição ou local |
| **3** | **Cadastros** (5.2) e **Incorporação** com fotos | Cadastrar um bem completo e vê-lo na planilha e no Drive |
| **4** | **Leitura de plaquetas** pela câmera (5.1) | Critérios do 5.1 cumpridos |
| **5** | **Levantamento rápido** e rascunhos (5.4) | Registrar 10 bens em sequência e finalizar depois |
| **6** | **Alteração, Transferência, Desincorporação** | Cada operação grava histórico e respeita as regras |
| **7** | **Retirada, termo, assinatura remota e retorno** | Termo assinado em dois celulares diferentes, salvo no Drive |
| **8** | **Scanner de documentos** e **editor de fotos** | Critérios do 5.11 e 5.12 cumpridos |
| **9** | **Inventário** (5.10), **conferência por data / Wareline** (5.17) e **relatórios** (5.16) | Critérios do 5.10 cumpridos e lista do dia exportável |
| **10** | **Impressão de etiquetas** (5.18; só o plano B até escolher a impressora), **backup** e ajustes finais | Etiqueta 45 × 20 mm gerada em imagem/PDF e backup automático funcionando |

---

## 9. Pendências em aberto e padrões provisórios

**Para construir o app agora, use estes PADRÕES PROVISÓRIOS** nos itens ainda não decididos. Deixe cada um **fácil de mudar** (uma configuração) e **liste ao usuário, no fim, o que assumiu**, para ele ajustar.

| Item ainda em aberto | Padrão provisório |
|---|---|
| Layout do painel no computador (5.14) | Seguir a descrição do 5.14; mostrar uma **prévia ao usuário** na etapa 2 |
| Importação, relatórios e backup (5.15 e 5.16) | **Entram** (etapas 1, 9 e 10) |
| Alterar o número de patrimônio (5.5) | **Permitido**, exigindo **justificativa**, e grava no histórico |
| Termo de transferência (5.6) | **Não** gera termo; só registra no histórico |
| Assinaturas na baixa (5.9) | **Não** exige assinatura; exige **motivo e documento** |
| Bem vira `FORA DO HOSPITAL` (5.7.1) | **Assim que o usuário confirmar a saída**; as assinaturas que faltarem aparecem como pendentes |
| Validade jurídica da assinatura (5.7.1) | **Registro simples de aceite** |
| Perfis de usuário (seção 7) | **Um perfil só (administrador)**; estrutura pronta para perfis futuros |
| Tecnologia do backend (seção 1) | **O Code propõe e explica em uma frase** a opção mais simples (preferência: Apps Script, com implantação por linha de comando para facilitar atualizações) e **segue se o usuário concordar** |
| Cores exatas dos temas (seção 6) | Definir e **mostrar prévia** (claro e escuro) antes de aplicar em todas as telas |
| Impressora de etiquetas (5.18) | **Só o plano B** (imagem ou PDF de 45 × 20 mm); ligação direta depois que o usuário escolher o modelo |

**Lista original das pendências (referência):**

- [ ] Layout final do **painel no computador** (5.14).
- [ ] **Importação** e **relatórios/backup**: confirmar que entram (5.15 e 5.16).
- [ ] **Alterar número de patrimônio** é permitido? (5.5).
- [ ] **Termo de transferência** e **assinaturas na baixa** (5.6 e 5.9).
- [ ] O bem sai como `FORA DO HOSPITAL` só **depois de todas as assinaturas**? (5.7.1).
- [ ] **Validade jurídica** da assinatura (5.7.1).
- [ ] **Perfis de usuário** (administrador e operador) (seção 7).
- [ ] **Tecnologia do backend novo** (seção 1).
- [x] ~~Modelo do termo e fila de pendências do app antigo~~: **recebido e incorporado** (seções 3.3, 5.7.1, 5.1, 5.11, 5.12, 6 e 7).
- [x] ~~Envio automático ou manual~~: **manual** (decidido, 3.3).
- [x] ~~Linha "Responsável pelo patrimônio"~~: **opcional** (decidido, 5.7.1).
- [x] ~~Cores~~: **cores diferentes por ação**, fundo mais branco e **tema claro/escuro** (decidido, seção 6). Falta aprovar as cores exatas em prévia.
- [ ] **Impressão de etiquetas** (5.18): entra, **um bem por vez**, etiqueta de **45 × 20 mm** em preto e branco com o logo. Falta: **escolher o modelo da impressora** (Wi-Fi e Bluetooth), o **arquivo do logotipo** e **confirmar o formato do código de barras** (o Code descobre lendo as plaquetas reais).
- [x] ~~Retirada com vários bens em sequência~~: **um bem por vez** (decidido, 5.7).
- [ ] **Tela "O que lançar no Wareline"** (5.17): confirmar que entra.
