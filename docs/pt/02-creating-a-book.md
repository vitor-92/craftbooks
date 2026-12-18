# Criando um livro na plataforma

## 1. Novo livro

Clique em **+ novo** na lista de livros e preencha:

- **Tema:** seja específico. "cute baby dinosaurs doing everyday activities" vende melhor que "dinosaurs".
- **Público:** define a espessura do traço e o nível de detalhe.
  - Crianças pequenas (2–5): *Bold & Easy*, formas grandes.
  - Crianças (4–8): cartoon.
  - Adultos: detalhado, mandala, *cozy*.
- **Formato:** **8,5" × 11"** é o padrão do mercado. Quadrado (8,5 × 8,5) funciona bem para infantil.
- **Nº de desenhos:** 30–50 é o comum. Mais páginas aumentam o custo de impressão (veja [Preços](07-pricing-and-royalties.md)).

## 2. Aba Livro

- **Título, subtítulo, autor/marca:** aparecem na folha de rosto, no copyright e na capa. O autor pode ser uma marca editorial (ex.: "Sunny Crayon Press").
- **Idade fora do título.** O título fica curto e limpo (ex.: "Little Dino Snow Day Coloring Book"). A faixa etária vai no **subtítulo** ("...for Kids Ages 4-8"), que ajuda na busca da Amazon, e no **selo "AGES 4-8"** no canto da capa. O campo **Faixa etária** (aba Livro) acompanha o público; deixe vazio para não ter selo.
- O botão **sugerir** do "Novo livro" já propõe tema, título e subtítulo.
- **Estilo do traço:** preset base para todos os prompts.
- **Páginas extras:** folha de rosto, copyright (com aviso de uso de IA), "This book belongs to", "Test your colors" e "Thank you" (pede avaliação).
- **Formato KDP:**
  - **Sem sangria (No Bleed)** é o normal para livro de colorir, porque o desenho fica dentro da margem.
  - **Margem de segurança** de 0,5" protege contra a variação de corte da gráfica.
  - **Preto e branco puro** remove cinzas que a IA às vezes coloca.
- O cartão **Números do livro** mostra páginas do PDF, lombada, custo de impressão, preço mínimo e royalty.

## 3. Aba Referências

1. Arraste imagens com o **estilo** desejado: páginas que você admira, rascunhos seus, um personagem **seu**. Ou escolha de **1 a 5 imagens** e clique em **Gerar com Codex**: ele cria referências a partir do tema, estilo e público (folha de personagem, cena completa, página simples, cenário, página detalhada). Cada uma leva ~45 s.
   - As geradas aparecem com o selo **IA · Codex**. Apague as que não gostar (lixeira → **Apagar** para confirmar).
2. Clique em **Analisar estilo com Claude**. Ele olha as imagens e escreve **notas de estilo** em inglês, que entram em todos os prompts.
3. Edite as notas à vontade e aceite o preset sugerido, se fizer sentido.

> Referências guiam o **estilo**, não devem ser copiadas. Nunca use personagens de terceiros (Disney, Pokémon, Bluey etc.). Veja [Regras](08-rules-rights-and-ai.md).

As **3 primeiras** referências também são **anexadas** a cada geração no Codex como guia de estilo (chip "anexada"). As demais servem só para a análise do Claude. Use as melhores como as 3 primeiras.

## 4. Aba Páginas

1. **Adicionar páginas:** escolha "completar até 30 / 40 / **50** / 60 desenhos". Cada opção mostra o nº de páginas, o custo de impressão e o lucro por venda. **50 desenhos = 108 páginas** é o ponto ideal: custo mínimo e preço de US$ 9,99 com 60% de royalty.
   - O Claude cria cenas novas no mesmo universo, sem repetir as que já existem. Dá para escrever um direcionamento (ex.: "mais bichinhos diferentes").
   - Com **"Gerar as imagens logo em seguida"** marcado, o Codex já desenha tudo (~45 s por imagem, 3 por vez). Desmarcado, só cria os prompts para você revisar.
2. Revise os prompts: clique no texto para editar e veja o **prompt final** enviado ao gerador de imagem.
3. **Gere 1–2 páginas primeiro** (botão *gerar* no card) e confira o estilo. Ajuste as notas e o preset se precisar.
4. **Gerar pendentes:** manda tudo para a fila. O Codex gera 3 páginas em paralelo, cerca de 40–50 s cada; um livro de 50 páginas leva uns 15 minutos. Acompanhe pelo painel de tarefas no canto ou pela **Fila**.
5. Revise cada página (clique para ampliar):
   - **A** aprova a página; as setas ← → navegam entre páginas.
   - **Refazer** gera nova versão. As anteriores ficam salvas nas bolinhas de versão.
   - **⬆ (enviar)** troca a imagem por um arquivo seu.
   - **↑ ↓** reordenam. A ordem da aba é a ordem do livro.
6. Só entram no PDF páginas **prontas** ou **aprovadas**. Aprove tudo para fechar a etapa.

**O que reprovar:** texto/letras na imagem, cinza ou sombreado, linhas abertas demais, mãos/patas deformadas, cenas repetidas, qualquer coisa parecida com personagem conhecido.

## 5. Aba Capa

- **Preencher capa (IA):** o Claude olha até 6 desenhos prontos, a arte atual (se houver) e as infos do livro, e preenche o prompt da capa, o texto da contracapa e as cores (fundo, texto e selo). O app garante contraste legível. Marque **Gerar a arte da capa em seguida** para já mandar o Codex desenhar.
- Ao gerar a capa, o Codex recebe 3 desenhos do miolo como referência de personagens, então a capa colorida mostra os mesmos bichinhos do livro.
- O **prompt da capa** também é criado pelo Claude no planejamento; edite à vontade.
- **"A IA escreve o título na arte"**:
  - Marcado: o modelo desenha a tipografia, o que fica mais bonito. Confira a ortografia!
  - Desmarcado: o app sobrepõe o título numa faixa.
- **Área segura:** toda arte gerada pela IA é encaixada **dentro da área segura do KDP**, 0,125" para dentro do refile, com uma folga a mais. A faixa até a sangria é preenchida com um prolongamento desfocado da própria arte, então nada importante é cortado. Capas antigas mostram o aviso "Esta arte vai de borda a borda", com o botão **Ajustar à área segura**. Artes enviadas por você (botão *Enviar arte*) não são alteradas: deixe a margem você mesmo.
- **Selo de idade:** círculo "AGES 4-8" no canto superior direito, com a cor que você escolher. O prompt da capa pede à IA para deixar esse canto livre.
- **Gerar capa** ou **Enviar arte** (se você fez a capa no Canva, por exemplo).
- A **contracapa** é montada automaticamente:
  - cor de fundo, 3 miniaturas de páginas e o texto;
  - a área do **código de barras** (canto inferior direito) fica livre.
- A **lombada** é calculada pelo nº de páginas. Texto na lombada só com 80+ páginas (regra do KDP).

## 6. Aba Anúncio

**Criar com Claude** gera título, subtítulo, descrição (HTML aceito pelo KDP), 7 palavras-chave, 3 categorias, faixa etária e preço sugerido. Cada campo tem **copiar** para colar no KDP. Detalhes em [Anúncio e SEO](06-listing-and-seo.md).

## 7. Aba Revisão

Antes de exportar, passe item por item e clique em **Marcar como revisado**. São 7 itens:

1. título, subtítulo e autor;
2. desenhos, um por um (clique no desenho para aprovar ou desaprovar);
3. PDF do miolo, visto ali mesmo;
4. capa completa em PDF;
5. anúncio;
6. configurações do KDP;
7. direitos autorais e IA.

- Ao marcar um item, a tela pula para o próximo pendente. A barra à esquerda mostra o progresso.
- **A marca cai sozinha** se o conteúdo mudar depois (ex.: refez uma página, trocou o título). Aí o item aparece como "mudou desde a revisão".
- Se um PDF ficou desatualizado, use **Gerar PDFs de novo**.
- A aba Exportar mostra o progresso da revisão na pré-checagem e no checklist.

## 8. Aba Exportar

1. Leia a **pré-checagem** e resolva os itens vermelhos.
2. **PDF do miolo** e **PDF da capa**: os arquivos ficam em `exports/` e abrem em nova aba.
3. Abra os PDFs e confira página por página.
4. Siga o **checklist** e o guia [Publicar no KDP](05-publishing-on-kdp.md).

> Se você mudar páginas depois de exportar a capa, **exporte a capa de novo**: a largura da lombada depende do nº de páginas.
