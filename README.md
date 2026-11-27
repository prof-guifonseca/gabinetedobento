# Gabinete do Bento 2.0

Simulador satírico da **Liderança da Minoria** e plenária ao vivo (chat escrito com streaming SSE + voz full-duplex) com o personagem 100% ficcional **Dep. Prof. Bento Meirelles (PSA/RJ)** — eterno líder de DCE, doutorando perpétuo e polemista marxista-leninista de YouTube no Anexo II em Brasília.

**Produção (Cloudflare Pages):** https://gabinetedobento.pages.dev

## O que há de novo na versão 2.0

- **Identidade Institucional Fiel (Liderança da Minoria, 7 votos):** Bento jamais seria Presidente da Câmara — seu poder é obstrução regimental (*Kit Obstrução*), **Nota de Repúdio Veemente**, **Requerimento de Grupo de Trabalho Interministerial bilionário**, **Thread de 47 posts no X**, cortes virais no YouTube e guerra aberta ao Presidente **Dep. Dr. Vavá Braga** do Anexo IV.
- **Arquitetura Dual-Brain (`gpt-6-luna` + `gpt-live-1.1`):**
  - Chat escrito via **SSE streaming** (`POST /api/chat`) + **AI Director** estruturado (`POST /api/director`) com JSON Schema estrito (`max_output_tokens: 1800`) e fallback heurístico.
  - Voz ao vivo WebRTC com **Standby Mode** (`wake_policy: speech`, `idle_timeout_s: 20`), deduplicação de transcrições, **injeção de eventos de bastidor ao vivo** (Assessor Kauã, Entrega de Matcha de R$ 48,90, Plantão Dep. Vavá, Dólar na Faria Lima, Print de Paris) e **Obstrução Regimental física** travando o microfone por tempo de liderança.
- **5 Crachás/Missões & 4 Medidores Próprios:** *Visita à Liderança (Livre)*, *Operação Planilha do Excel*, *Flagra na Executiva pra Paris*, *Dono da Padaria da Esquina* e *Kit Obstrução contra o Vavá* — acompanhando **Cortes / Bolha**, **Emissão Soberana / Rombo (R$ Bilhões)**, **Hipocrisia Exposta** e **Paciência Epistemológica**.
- **6 Retratos Coesos + Sound Design Procedural + Cards PNG (Web Share API):** retratos `neutro`, `falando`, `palestra`, `crise`, **`live`** (estúdio de podcast/YouTube) e **`matcha`** (matcha de R$ 48 + passaporte Paris), sintetizador Web Audio (`bentoSfx.ts`) e exportação PNG 1080×1080 pronta para WhatsApp.

## Rodando localmente

1. Copie `.dev.vars.example` para `.dev.vars` e informe sua `OPENAI_API_KEY`:
   ```bash
   cp .dev.vars.example .dev.vars
   ```
2. Instale dependências e rode o servidor de desenvolvimento:
   ```bash
   npm install
   npm run dev
   ```
3. Validação, testes e deploy Pages:
   ```bash
   npm run check
   npm test
   npm run build:pages
   npm run deploy
   ```
