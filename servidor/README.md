# Servidor do seu rastreamento (grátis)

É este servidor que recebe o aviso de venda de **todos os gateways — Cakto, Wiven, Lastlink e Hotmart** — e
toca a notificação no seu celular, mesmo com o app fechado.

## Publicar de graça (uma vez só)

1. Cria conta gratuita no **render.com** (ou railway.app).
2. **New → Web Service** e aponta para esta pasta `servidor/`
   (ou sobe os arquivos dela num repositório seu no GitHub e conecta).
3. Comando de instalação: `npm install` · Comando para iniciar: `npm start`.
4. No seu computador/celular, gera as chaves de notificação uma vez:
   `npm install` e depois `npm run gerar-vapid`.
5. No Render, em **Environment**, cola as variáveis do `.env.example`
   com as chaves geradas. A chave **privada** fica só lá, nunca no app.
6. Publica. Você ganha um endereço tipo `https://seu-servidor.onrender.com`.

## Ligar no app

1. Abre o app → **Ajustes → Webhooks** e cola o endereço do servidor
   nos três gateways. O app monta o link de cada um sozinho.
2. Toca em **Copiar link do webhook** e cola no gateway
   (produto → Webhooks → evento de compra aprovada).
3. Em **Ajustes → Notificações**, cola a chave **pública** VAPID
   (ou pega em `https://seu-servidor.onrender.com/vapid-publica`)
   e toca em **Ligar aviso de venda**.

Pronto: vendeu, apita no celular. 🎉

## Avisos honestos

- No plano gratuito do Render o servidor "dorme" sem uso e demora uns
  segundos para acordar no primeiro aviso. A venda não se perde: o
  gateway tenta de novo e a notificação chega com um pequeno atraso.
- As vendas ficam em `dados.json` no servidor. Em hospedagem gratuita
  esse arquivo pode zerar quando o servidor reinicia — para o começo
  serve; quando tiver caixa, liga um banco gratuito de verdade.
- Se quiser proteção extra, defina `WEBHOOK_SECRET` no servidor e
  cole a mesma chave no app/gateway.

## Notificações personalizadas

A mensagem muda conforme a venda (primeira do dia, venda boa, venda
grande, meta do dia batida), sempre com valor, oferta e anúncio/UTM.
Também tem resumo do meio-dia, resumo do fim do dia e aviso se ficar
muitas horas sem vender. Tudo isso você liga, desliga e ajusta no app,
em **Ajustes → Notificação personalizada** (horários, meta do dia,
valores de venda boa/grande). Ao salvar com o servidor ligado, o app
manda as preferências para cá (`POST /config-notificacoes`) e o servidor
usa as mesmas regras no push, mesmo com o app fechado.

Os resumos por horário são conferidos a cada minuto **enquanto o
servidor estiver publicado e acordado**. No plano gratuito ele dorme
sem uso, então o resumo pode atrasar até algo acordar o servidor
(uma venda nova, por exemplo). Para não atrasar, um serviço de cron
gratuito pode chamar o endereço do servidor a cada poucos minutos
só para manter ele acordado. Sem servidor publicado, os resumos
tocam só com o app aberto no celular.
