# Especificações técnicas do KDP (paperback)

O ColorForge aplica estas regras automaticamente. Elas estão aqui para você entender e conferir. Fonte: páginas de ajuda do KDP (*Paperback Submission Guidelines*, *Trim Size, Bleed and Margins*, *Create a Paperback Cover*).

## Formato (trim size)

| Formato | Uso típico | Custo de impressão |
|---|---|---|
| **8,5" × 11"** | padrão de livro de colorir | formato "grande" |
| 8,5" × 8,5" / 8,25" × 8,25" | infantil, quadrado | formato "grande" |
| 8" × 10" | infantil/adulto | formato "grande" |
| 6" × 9" | bolso, adulto | formato "regular" (mais barato) |

## Miolo (interior)

- **Páginas:** mínimo **24**, máximo **828** (preto e branco, papel branco). O app completa com páginas em branco se faltar e deixa o total par.
- **Arquivo:** PDF, uma página por página do livro, no tamanho do trim. Com sangria, o PDF tem **+0,125" na largura e +0,25" na altura**.
- **Resolução:** imagens com **300 DPI** ou mais. O app amplia e avisa se alguma página ficar abaixo disso.
- **Margens mínimas:**

| Nº de páginas | Margem interna (gutter) |
|---|---|
| 24–150 | 0,375" |
| 151–300 | 0,5" |
| 301–500 | 0,625" |
| 501–700 | 0,75" |
| 701–828 | 0,875" |

  - Margem externa (topo, base e lado de fora): **0,25"** sem sangria, **0,375"** com sangria.
  - O app ainda aplica uma **margem de segurança** (padrão 0,5") para o desenho nunca encostar no corte.
- **Impressão de um lado só:** padrão em livros de colorir. Cada desenho fica numa página ímpar (direita), com o verso em branco, para não manchar com canetinha. Páginas em branco isoladas são aceitas pelo KDP. Evite **sequências longas** de páginas vazias, que o revisor pode questionar.
- **Tinta:** preto (*Black & white interior*). As páginas saem em escala de cinza/preto puro.

## Capa (cover)

- **Arquivo único em PDF** com contracapa + lombada + capa, nessa ordem da esquerda para a direita.
- **Sangria de 0,125"** em todos os lados.
- **Largura total** = 0,125 + largura do trim + lombada + largura do trim + 0,125
- **Altura total** = 0,125 + altura do trim + 0,125
- **Lombada (papel branco)** = nº de páginas × **0,002252"**. No papel creme, × 0,0025".
  - Exemplo: 92 páginas em 8,5×11 → lombada 0,207" → capa **17,457" × 11,25"**.
- **Texto na lombada:** só com **80 páginas ou mais**, com folga de 0,0625" de cada lado.
- **Código de barras:** o KDP imprime numa área de **2" × 1,2"** no canto inferior direito da contracapa. Deixe essa área livre: o app já deixa.
- **Zona segura:** mantenha texto e elementos importantes a pelo menos 0,125" do corte (o app usa 0,375" na contracapa).
- **Resolução:** 300 DPI.
- **Acabamento:** *Matte* (fosco) é o preferido em livros de colorir. *Glossy* (brilhante) destaca cores vivas.

> O KDP tem um gerador oficial de gabarito de capa (*Cover Calculator / template*). Use-o para conferir se quiser montar a capa em outro programa: informe trim, nº de páginas e tipo de papel.

## Arquivos gerados pelo ColorForge

```
exports/interior-8.5x11-92p.pdf                miolo
exports/cover-8.5x11-92p-spine0.207in.pdf      capa (lombada no nome)
```

Se o nº de páginas mudar, **regenere a capa**.

## Próximo

[Publicar no KDP, tela por tela](05-publishing-on-kdp.md)
