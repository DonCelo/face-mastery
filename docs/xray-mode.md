# Modo Raio-X (X-ray mode)

A anatomia do atlas acompanha o rosto do professor na câmera e entra na gravação.

## Uso
1. Estúdio → ligue a câmera → painel direito **Raio-X** → **Ativar Raio-X** (atalho `Alt+Y`).
2. Na primeira vez o navegador baixa o rastreador facial (~15 MB, depois fica em cache). O status mostra
   "Procurando o rosto" até o rosto aparecer e "Rosto rastreado" em seguida.
3. Escolha as camadas (ossos, músculos, nervos, vasos, olhos e glândulas, cérebro, contorno da pele), o visual (Raio-X ou sólido),
   a intensidade e quanto do rosto real aparece.
4. **Revelar** mostra só um lado ou uma metade do rosto, com corte ajustável.
5. A estrutura selecionada no atlas ou na busca brilha em dourado sobre o rosto.
6. Se a anatomia ficar deslocada para o seu rosto, use **Ajuste fino ao rosto** (tamanho, largura, altura, profundidade e posição).
   O ajuste fica salvo neste navegador.

Funciona em qualquer cena que mostre a câmera, inclusive com a câmera pequena ou flutuante: o overlay usa o mesmo recorte,
zoom e espelhamento da imagem da câmera.

## Como funciona
- `src/studio/xray/XrayEngine.ts`: MediaPipe Face Landmarker (modo vídeo, 1 rosto, blendshapes e matriz de transformação facial)
  + uma cena three.js própria, renderizada num canvas transparente na proporção da câmera.
- A matriz facial posiciona a cabeça; 13 pontos do rosto corrigem escala e posição na tela a cada quadro; o blendshape `jawOpen`
  gira a mandíbula e os dentes inferiores em torno da articulação temporomandibular.
- O atlas (`head-lite.glb`) é colocado no espaço do rosto pela matriz fixa `ATLAS_TO_FACE` (`src/studio/xray/alignment.ts`),
  gerada por `node scripts/xray-align.mjs <index.html do X-Ray Mirror>`: ajuste de similaridade com ICP do crânio e da mandíbula
  do atlas sobre o crânio de referência do X-Ray Mirror (os dois vêm do BodyParts3D). Erro médio (RMS aparado): 0,23 cm.
- O compositor desenha o overlay logo depois da câmera (`drawFrame`, campo `xray`) e adiciona o crédito Z-Anatomy.

## Privacidade
O rastreamento roda no computador. O modelo (`public/models/face_landmarker.task`) e o wasm são servidos pelo próprio site.
`@mediapipe/tasks-vision` está fixado em **0.10.35**: a partir da 1.0 a biblioteca envia estatísticas de uso para
`odml.pa.googleapis.com`. O teste E2E falha se o modo fizer qualquer requisição para fora do site.

## Limites
- Anatomia genérica (um único modelo adulto), escalada ao rosto: representação didática, não a anatomia real do professor
  nem previsão clínica.
- Não há mãos com ossos (o X-Ray Mirror original tem); SMAS, compartimentos de gordura e ligamentos continuam ausentes do atlas
  (`docs/anatomy-inventory.md`).
- Em computadores sem GPU o rastreamento cai para CPU e fica mais lento.

## Créditos
Adaptado do **X-Ray Mirror** de Hashem Al-Ghaili (https://github.com/Hashem-Al-Ghaili/xray-mirror, licença MIT).
Anatomia: Z-Anatomy / BodyParts3D © DBCLS (CC BY-SA 4.0). Rastreamento: MediaPipe © Google (Apache-2.0).
