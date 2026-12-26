# Controle de estoque e patrimônio — SAO 7 BBM - CANELAS

Aplicativo web instalável (PWA) para gestão compartilhada de materiais. A versão publicada conecta ao projeto Supabase `wnyqpgbtcechpagmmnne`.

## Publicar na internet

1. No projeto Supabase, abra **SQL Editor** e execute todo o arquivo [`supabase.sql`](supabase.sql).
2. No GitHub, abra **Settings → Pages** e selecione **GitHub Actions** como origem de publicação.
3. Envie as alterações para a branch `main` ou execute manualmente **Actions → Publicar aplicativo web → Run workflow**.
4. Ao concluir a ação, abra **Settings → Pages** para acessar o endereço público, normalmente `https://lazaromoncao.github.io/SAO-7-BBM-CANELAS/`.
5. No Supabase, em **Authentication → URL Configuration**, adicione o endereço publicado em **Redirect URLs**. Se a confirmação de e-mail estiver habilitada, use também esse endereço como **Site URL**.
6. Acesse o site e crie uma conta para cada usuário autorizado.

O workflow gera os arquivos estáticos em `dist` e publica automaticamente as atualizações da branch `main`. O build configura a URL do Supabase e usa a chave publishable existente no projeto. Essa chave é pública por definição; nunca use uma chave `service_role` ou `sb_secret_` no navegador.

## Desenvolvimento local

```sh
npm ci
npm run build:web
```

Abra `dist/index.html` por um servidor local HTTPS/HTTP; o acesso aos dados exige que o SQL do Supabase tenha sido executado. Consulte [`LEIA-ME-original.txt`](LEIA-ME-original.txt) para detalhes de uso e segurança.
