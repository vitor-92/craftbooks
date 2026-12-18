# Regras, direitos autorais e IA

**Leia antes de publicar.** A maioria das contas KDP suspensas cai em direitos autorais, marcas ou conteúdo "decepcionante".

## Direitos autorais e marcas

- **Nunca** use personagens, nomes ou logos de terceiros: Disney, Marvel, Pokémon, Bluey, Peppa Pig, Hello Kitty, Minecraft, Sonic, Barbie, Crayola etc.
  - Isso vale para desenhos, título, subtítulo, descrição **e palavras-chave**.
  - Também vale para "fan art" e "inspired by".
- Cuidado com **estilos e traços muito característicos** de artistas vivos e com prompts que pedem "in the style of [artista]".
- Imagens de referência servem para **estilo genérico**. Não envie páginas de outros livros esperando cópias.
- Se o gerador de imagem criar algo parecido com um personagem conhecido, **reprove a página**.

### Armadilhas comuns em livros de colorir

| Situação | Parece seguro, mas… | O que fazer |
|---|---|---|
| **"Domínio público"** (Winnie-the-Pooh de 1926, Mickey de *Steamboat Willie*, 1928) | Só a **versão original** caiu em domínio público. As **marcas** da Disney continuam ativas e não expiram enquanto forem renovadas. Visual ou título que faça o comprador pensar em Disney = risco de marca | Evite totalmente |
| **Natal** | **Rudolph**, **Frosty the Snowman** e **Grinch** ainda são protegidos por copyright e/ou marca. O espólio do Dr. Seuss é conhecido por agir contra uso não autorizado. *Elf on the Shelf* é marca | Use figuras genéricas: Santa Claus, renas, boneco de neve, elfos, gingerbread |
| **"Zentangle"** | É **marca registrada** da Zentangle, Inc., que pede autorização por escrito para uso em nome de produto | Escreva *tangle patterns*, *doodle patterns*, *pattern art* |
| **Marcas de material de arte** (Crayola, Sharpie, Prismacolor, Copic) | Citar no título ou palavra-chave é uso de marca | "crayons", "markers", "colored pencils" |
| **Personagem "parecido"** | Descrever sem nomear ("rato de shorts vermelhos e luvas brancas") continua sendo cópia | Crie personagens próprios |
| **Pessoas, times, carros, prédios** | Celebridades (direito de imagem), ligas esportivas, marcas de carros (Jeep, Ferrari…) | Genérico: "race car", "football player" |
| **Palavras comuns que são marca** | Até termos que parecem genéricos podem ser marcas registradas na classe de livros/papel | Na dúvida, pesquise no [USPTO Trademark Search](https://tmsearch.uspto.gov/) |

Há relatos de **contas KDP de livros de colorir encerradas** por causa de marcas em **títulos/subtítulos**. O KDP aplica os próprios termos, mesmo sem reclamação do dono da marca.

### O que o ColorForge faz automaticamente

1. **Regras de PI em todos os prompts do Claude:** planejamento das páginas, anúncio, sugestão de tema e análise de referências. Ele é instruído a criar só material **original** e evitar tudo da tabela acima.
2. **Reforço no prompt de imagem:** cada geração inclui *"All characters and designs are 100% original; must not resemble any existing copyrighted or trademarked character, mascot, brand, logo or real person"*.
3. **Varredura de termos de risco:** confere título, subtítulo, tema, notas de estilo, prompts e legendas das páginas, capa, descrição e palavras-chave, comparando com uma lista de franquias, personagens e marcas.
   - O resultado aparece na **pré-checagem** (aba Exportar) e em avisos nas abas **Páginas** e **Anúncio**.
   - Termos que o KDP proíbe nos metadados ("best seller", "#1", "free"…) também são apontados.
4. **Botão "sugerir"** (novo livro): descarta e refaz sugestões que contenham termos protegidos.

> A varredura pega **nomes**, não **imagens**. Um desenho pode lembrar um personagem famoso mesmo sem nenhum nome no prompt. **A revisão visual de cada página continua sendo sua.** Ela é o filtro final. E nada disto é aconselhamento jurídico: para casos de dúvida real, consulte um advogado de propriedade intelectual.

### Fontes

- KDP: [Content Guidelines](https://kdp.amazon.com/en_US/help/topic/G200672390) · [Intellectual Property Rights](https://kdp.amazon.com/en_US/help/topic/G200672400) · [Metadata Guidelines](https://kdp.amazon.com/help/topic/G201097560)
- Domínio público × marca: [Duke Center for the Study of the Public Domain: Mickey](https://web.law.duke.edu/cspd/mickey/) · [Duke: Brand Culture vs the Public Domain](https://web.law.duke.edu/cspd/publicdomainday/2022/bcvpd/) · [Harvard Law sobre Mickey e Pooh](https://hls.harvard.edu/today/harvard-law-i-p-expert-explains-how-disney-has-influenced-u-s-copyright-law-to-protect-mickey-mouse-and-winnie-the-pooh)
- Natal: [Plagiarism Today: Rankin/Bass Christmas specials](https://www.plagiarismtoday.com/2024/12/10/copyright-and-the-rankin-bass-christmas-specials/) · [Techdirt: Grinch IP](https://www.techdirt.com/2023/12/12/how-the-grinchs-intellectual-property-stole-christmas/) · [PetaPixel: Grinch-themed shoots](https://petapixel.com/2023/12/11/photographers-warned-they-could-be-sued-for-grinch-themed-shoots)
- Zentangle: [Zentangle IP Guidelines](https://Zentangle.com/pages/intellectual-property-guidelines) · [Registro ZENTANGLE (Justia)](https://trademark.justia.com/owners/zentangle-inc-1994115)
- Relato de conta encerrada (fonte secundária): [readmedium: KDP low content creators](https://readmedium.com/if-you-are-a-kdp-low-content-creator-you-need-to-read-this-right-away-c58127cb2810)

## Conteúdo gerado por IA

- **Declare** no KDP (tela *Content*): imagens geradas por IA = *AI-generated*. Veja [Publicar no KDP](05-publishing-on-kdp.md).
- A página de copyright gerada pelo app já diz: *"Illustrations were created with the assistance of AI tools and curated by the author."*
- Licença de uso: pelos termos da OpenAI, o conteúdo gerado (output) pertence a você e pode ser usado comercialmente, desde que respeite as políticas de uso. Se usar a EveryGen, confira se o seu plano inclui uso comercial (os planos pagos incluem). Guarde comprovante do plano ativo na época da geração.
- Nos EUA, imagens puramente geradas por IA podem **não ter proteção de copyright**. Sua contribuição criativa (seleção, organização, edição, textos) agrega proteção. Na prática: outros podem copiar desenhos 100% IA, então sua vantagem está na **curadoria, marca e capa**.

## Qualidade: o que derruba livros

O KDP remove livros com "*disappointing customer experience*":

- desenhos repetidos ou quase iguais;
- imagens com defeitos visíveis (membros extras, texto embaralhado, linhas quebradas);
- miolo diferente do que a capa ou a descrição prometem;
- páginas com cinza/sombra (não dá para colorir), baixa resolução, conteúdo cortado;
- título/descrição enganosos (ex.: "100 pages" quando são 50 desenhos; seja claro: *50 designs, 108 pages*).

**Revise cada página no PDF** antes de enviar e peça uma **prova impressa** no primeiro livro de cada estilo.

## Conteúdo para crianças

- Nada assustador demais, violento ou inadequado para a faixa etária declarada.
- Halloween infantil: fofo, não macabro.

## Limites e conduta

- Publique **poucos títulos por dia** (o KDP tem limite diário). Qualidade > quantidade.
- Não publique o mesmo livro várias vezes com títulos diferentes (conteúdo duplicado).
- Não peça avaliações em troca de algo, nem avalie seus próprios livros (amigos e família também não). Isso viola as regras da Amazon.

## Se receber um e-mail do KDP

- Leia com calma e responda **com educação e objetividade**, explicando seus direitos sobre o conteúdo (ex.: imagens geradas por você com ferramenta licenciada, plano comercial X).
- Remova o que for pedido. Não reenvie o mesmo conteúdo problemático com outro título.
