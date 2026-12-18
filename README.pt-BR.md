# ColorForge

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

*[Read in English](README.md)*

O ColorForge é um app web local que transforma um tema num **livro de colorir pronto para impressão** na **Amazon KDP (amazon.com)**. Ele planeja as páginas, gera os desenhos e a arte da capa com IA, deixa você revisar tudo, escreve o anúncio da Amazon e monta os PDFs do miolo e da capa nas especificações do KDP.

Tudo roda no seu computador (Node + React), sem chave de API de IA: o app usa as ferramentas de IA em que você já está logado.

- **Imagens:** o app **Codex** (OpenAI, com assinatura do ChatGPT) desenha cada página e a capa com a ferramenta embutida `image_gen`, via `codex exec`.
- **Texto e visão:** o **Claude Code** (o CLI `claude`, com o seu login) planeja as páginas, lê suas imagens de referência, preenche a capa e escreve o anúncio.
- **Opcional:** a **EveryGen AI**, um serviço de imagens por créditos acessado via MCP, pode substituir o Codex como gerador de imagens.

> Captura de tela: *(espaço reservado: adicione aqui uma captura da tela do projeto, por exemplo `docs/developer/img/screenshot.png`)*

## Recursos

- **Assistente de livro novo:** o Claude sugere tema, título e subtítulo para o público e o estilo escolhidos, sem repetir temas que você já tem.
- **Estilos prontos** (Bold & Easy, Kids cartoon, Cozy, Detailed adult, Mandala, Realistic, Anime, Custom). **Imagens de referência** opcionais podem ser enviadas ou geradas, e o Claude as transforma em notas de estilo.
- **Planejamento das páginas:** o Claude escreve um prompt de imagem em inglês por página. Você pode editar, reescrever ou reordenar os prompts, ou adicionar páginas à mão.
- **Geração das imagens:** as páginas são geradas em paralelo numa fila em segundo plano. Se uma conta do Codex bater o limite de uso, a próxima assume. O traço é limpo e ampliado para 300 DPI.
- **Revisão:** compare versões, aprove páginas e siga um checklist de revisão. Um item revisado volta a ficar desmarcado sozinho se o conteúdo mudar depois.
- **Capa:** a arte da IA é encaixada dentro da área segura do KDP. O app adiciona o selo "AGES x-y", o selo "N COLORING PAGES", o texto da lombada (80+ páginas), o texto da contracapa, miniaturas de amostra e a área livre do código de barras.
- **Anúncio:** título, subtítulo, descrição em HTML, 7 palavras-chave, 3 categorias, faixa etária e preço sugerido.
- **Checagens KDP:** mínimo de páginas, regras da lombada, título + subtítulo abaixo de 200 caracteres, preço mínimo, DPI das imagens e uma varredura de propriedade intelectual que aponta personagens registrados, marcas e termos proibidos nos metadados.
- **Preço:** custo de impressão, royalty, preço sugerido e, opcionalmente, quanto chega na sua conta (retenção nos EUA e câmbio para BRL).
- **PDFs:** miolo (um desenho por página da direita, versos em branco, folha de rosto, copyright, "este livro pertence a", teste de cores e agradecimento opcionais) e capa completa. As fontes vão embutidas.
- **Interface bilíngue:** inglês e português (Brasil).

## Requisitos

| O quê | Para quê |
|---|---|
| **Node.js 22 LTS ou mais novo** (não há campo `engines`; o Vite 8 exige pelo menos a 20.19) | roda o servidor, o build e o `tsx` |
| **Windows 10/11** | o caminho padrão das imagens acha o app Codex via `Get-AppxPackage`. Em outros sistemas dá para apontar a Config para um binário `codex`, mas esse caminho não foi testado. |
| **App Codex da Microsoft Store**, logado com uma **assinatura do ChatGPT** | gerador de imagens padrão. É preciso o `codex.exe` completo que vem dentro do app. |
| **Claude Code CLI** (`npm i -g @anthropic-ai/claude-code`), logado | todas as tarefas de texto e visão |
| *Opcional:* conta na **EveryGen AI** + o servidor MCP dela adicionado ao Claude Code | gerador de imagens alternativo (usa créditos) |
| Uma **conta KDP** | para publicar (não é necessária para usar o app) |

## Começo rápido

```bash
git clone https://github.com/vitor-92/craftbooks.git
cd craftbooks
npm install
npm run dev
```

- Interface: <http://localhost:5177> (servidor de desenvolvimento do Vite)
- API: <http://127.0.0.1:5178> (Express; o Vite repassa `/api` para ela)

**No dia a dia, no Windows:** dê dois cliques em **`ColorForge.cmd`**. Ele roda `npm install` se faltar `node_modules`, compila a interface se faltar `web/dist`, abre <http://127.0.0.1:5178> e inicia o servidor em modo de produção (`npm start`). Depois de baixar código novo, rode `npm run build` uma vez: o script não recompila um `web/dist` que já existe.

Antes do primeiro livro, abra a tela **Config** do app. Ela mostra se o Codex e o Claude foram encontrados. O guia dentro do app (**Guia KDP**) explica a instalação e as conexões passo a passo.

## Como fazer um livro em 6 passos

1. **Criar:** clique em *Novo livro*. Escolha público, estilo, formato e número de desenhos, e digite um tema ou peça uma sugestão ao Claude.
2. **Referências (opcional):** envie ou gere algumas referências de estilo e clique em *Analisar estilo com Claude*, para o Claude escrever as notas de estilo.
3. **Páginas:** em *Adicionar páginas*, o Claude planeja as cenas (e pode já mandar gerar). Gere, refaça, edite ou envie imagens, e aprove as que gostar.
4. **Capa:** em *Preencher capa*, o Claude olha seus desenhos e escreve o prompt da capa, o texto da contracapa e as cores. Depois gere a arte da capa. Selos e lombada entram automaticamente.
5. **Anúncio:** o Claude escreve título, subtítulo, descrição, palavras-chave, categorias e preço para a Amazon. Corrija o que as checagens de KDP e de propriedade intelectual apontarem.
6. **Revisar e exportar:** siga o checklist de revisão, exporte o **PDF do miolo** e o **PDF da capa** e envie os dois ao KDP. O checklist de publicação e o guia dentro do app cobrem a parte do KDP.

## Idiomas

- **Interface do app:** inglês ou português (Brasil). Troque no seletor **EN | PT** no pé da barra lateral. A escolha fica salva em `data/config.json` e vale também para os logs das tarefas e para as explicações que o Claude escreve para você.
- **Livros:** sempre em **inglês**, porque a venda é só na amazon.com. Prompts, legendas, páginas extras, textos da capa e anúncio nunca são traduzidos.

## Estrutura do projeto

```
server/                API Express (TypeScript, roda com tsx)
  index.ts             rotas HTTP
  jobs.ts              fila de tarefas em segundo plano (planejar, gerar, capa, anúncio, conta)
  codex.ts             ponte com o CLI do Codex: geração de imagens, várias contas
  claude.ts            ponte com o CLI do Claude Code (stream-json), extração de JSON
  prompts.ts           todos os prompts enviados ao Claude e aos modelos de imagem
  ip-safety.ts         regras de propriedade intelectual e varredura de marcas/metadados
  images.ts            tratamento do line art e da capa (sharp)
  pdf.ts               PDFs do miolo e da capa (pdf-lib + Poppins embutida)
  kdp.ts               regras KDP: formatos, margens, lombada, custo de impressão, preço
  money.ts             impostos e câmbio USD→BRL (quanto chega na conta)
  counts.ts            mantém o "N desenhos" dos textos igual à contagem real
  categories.ts        categorias de livro (colorir ativa; atividades e diários planejados)
  styles.ts            estilos prontos e o prompt base de página para colorir
  store.ts             armazenamento JSON, config, trava de escrita por projeto
  i18n.ts, i18n/       traduções da interface no servidor
  fonts/               Poppins (OFL)
web/                   interface React (Vite)
  src/views/           telas e abas do projeto
  src/i18n.ts, i18n/   traduções da interface
docs/en/, docs/pt/     guia KDP dentro do app (mesmos nomes de arquivo em cada idioma)
docs/developer/        documentação para desenvolvedores (em inglês)
scripts/smoke-pdf.ts   teste de fumaça dos PDFs
data/                  (fora do git) seus projetos, imagens, PDFs, config, histórico de tarefas
ColorForge.cmd         atalho de inicialização no Windows
```

## Documentação

- **Usar o app e publicar no KDP:** o guia dentro do app, também em [`docs/pt/`](docs/pt/00-start-here.md) (inglês: [`docs/en/`](docs/en/00-start-here.md)).
- **Como funciona (desenvolvedores, em inglês):** [`docs/developer/`](docs/developer/README.md)
  - [Arquitetura](docs/developer/architecture.md)
  - [Geração de imagens (Codex e EveryGen)](docs/developer/image-generation.md)
  - [Integração com o Claude Code e prompts](docs/developer/claude-integration.md)
  - [PDFs e capa](docs/developer/pdf-and-cover.md)
  - [Tarefas e API HTTP](docs/developer/jobs-and-api.md)
  - [Preço e dinheiro](docs/developer/pricing-and-money.md)
  - [Internacionalização](docs/developer/i18n.md)
- **Como contribuir:** [CONTRIBUTING.md](CONTRIBUTING.md) (em inglês)

## Aviso

O ColorForge é um projeto independente. **Não tem vínculo com a Amazon, o Kindle Direct Publishing, a OpenAI, a Anthropic nem a EveryGen AI**, nem é endossado ou patrocinado por elas. Todos os nomes de produtos são marcas dos seus donos.

Você é responsável pelo que publica. Isso inclui seguir as diretrizes de conteúdo do KDP, **declarar o conteúdo gerado por IA** quando o KDP pedir e garantir que seus livros não violem direitos autorais, marcas ou direitos de imagem de ninguém. As checagens de propriedade intelectual do app são uma rede de proteção, não aconselhamento jurídico. As especificações, os custos de impressão e as taxas de royalty do KDP mudam: confira nas páginas de ajuda atuais do KDP antes de publicar. O uso do Codex, do Claude Code ou da EveryGen segue os termos e os limites de plano de cada um.

## Licença

MIT. Veja [LICENSE](LICENSE).
