# Controle de estoque local — SAO 7 BBM CANELAS

Este aplicativo funciona offline e guarda os materiais somente no armazenamento local do aparelho. Ele não usa login, sincronização ou compartilhamento pela internet. Os dados já existentes no banco Supabase da versão anterior não são apagados, mas não aparecem automaticamente nesta versão offline.

## Importar e exportar materiais

Use **Baixar modelo CSV** para obter o cabeçalho, preencha o arquivo e selecione **Importar CSV**. O arquivo deve estar em UTF-8 e usar vírgula ou ponto e vírgula como separador. As colunas obrigatórias são `Patrimônio`, `Material`, `Sala` e `Quantidade`; os demais campos podem ficar vazios. Salas aceitas: Sala de mergulho, Sala de incêndio, Sala de SAPA, Sala de Motores e Escritório.

Ao importar, registros com o mesmo patrimônio são atualizados; os demais são adicionados. **Exportar dados (CSV)** cria uma cópia que pode ser guardada fora do aparelho e importada em outro dispositivo. As fotos locais não são incluídas no CSV.

## Gerar o APK

Com as dependências Android disponíveis, execute `npm run android:build`. O APK de depuração é gerado em `android/app/build/outputs/apk/debug/app-debug.apk`.