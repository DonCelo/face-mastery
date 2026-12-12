# Rascunhos de roteiro com IA (Claude)

Na aba **Script** de cada aula, o cartão **Rascunho com IA** gera um rascunho do roteiro falado no modelo pedagógico
de 5 partes (Introdução, Fundamentação científica, Demonstração, Aplicação cirúrgica, Conclusão). O professor revisa,
edita e escolhe **Inserir no roteiro e teleprompter** (o texto anterior fica no histórico de versões) ou
**Adicionar ao final do roteiro**. O teleprompter lê o mesmo roteiro, então o rascunho aparece lá imediatamente.

## O que é enviado
Somente o plano da aula: título, descrição, objetivos, formato, duração, módulo, nome do curso e do professor, mais os
metadados bibliográficos (título, autores, capítulo, edição, ano, páginas) das referências associadas à aula, e as
orientações opcionais digitadas pelo professor. **Nunca** são enviados: notas privadas, casos clínicos, fotos, vídeos,
gravações ou qualquer arquivo. A lista é aplicada por whitelist em `src/ai/lessonScript.ts` (`parseLessonScriptRequest`),
tanto no navegador quanto no servidor. Nada é enviado sem o clique em "Gerar rascunho com IA".

## Regras do rascunho
- Cabeçalho fixo inserido pelo app (não pela IA): "RASCUNHO GERADO POR IA ... REVISÃO OBRIGATÓRIA DO PROFESSOR".
- Cada parágrafo é marcado: `[PLANO DA AULA]` (reformula o plano), `[SUGESTÃO IA]` (acrescentado pela IA),
  `[VERIFICAR]` (afirmação específica a conferir), `[REFERÊNCIA NECESSÁRIA]` (precisa de fonte).
- A IA é instruída a não inventar referências, citações, autores, páginas, estatísticas ou casos, a não descrever a técnica
  autoral RoundBlock SMAS-Pexia® (deixa `[CONTEÚDO AUTORAL DO PROFESSOR]`) e a indicar onde inserir material autorizado.
- Modelo padrão `claude-opus-5-5` (opção `claude-sonnet-5-5`), com fallback automático no servidor da Anthropic caso
  um filtro de segurança recuse o pedido.

## Como a chave da API fica protegida
O site é estático (GitHub Pages), então a chave **não pode** ir no código publicado. Há duas formas, escolhidas em
**Configurações → IA para rascunhos de roteiro**:

1. **Servidor seguro (recomendado).** A função `api/lesson-script.ts` roda na Vercel com a chave como variável de ambiente.
   - Importe o repositório na Vercel (framework: Vite).
   - Em Settings → Environment Variables defina:
     - `ANTHROPIC_API_KEY`: chave criada em https://platform.claude.com (Console da Anthropic);
     - `STUDIO_ACCESS_TOKEN`: um código longo e aleatório (ex.: `openssl rand -hex 24`); sem ele, qualquer pessoa que descubra
       o endereço poderia gastar seus créditos;
     - `ALLOWED_ORIGINS`: `https://doncelo.github.io` (e o domínio da Vercel, se usar o estúdio por lá).
   - No estúdio, informe o endereço `https://<projeto>.vercel.app/api/lesson-script` e o mesmo código de acesso.
   - Opcional: `VITE_AI_PROXY_URL` no build preenche o endereço por padrão.
   - O servidor não aceita prompts livres: recebe o plano estruturado e monta o prompt ele mesmo.
2. **Chave própria neste navegador.** A chave fica só no `localStorage` deste navegador (chave separada das configurações
   do estúdio) e é enviada direto à Anthropic. Qualquer pessoa ou extensão com acesso a este navegador pode lê-la: use uma
   chave exclusiva com limite de gasto baixo e apague-a com "Apagar chave e código".

Para desfazer: escolher outra forma de acesso, apagar a chave, ou remover as variáveis/função na Vercel. Nada disso afeta
os roteiros já salvos.
