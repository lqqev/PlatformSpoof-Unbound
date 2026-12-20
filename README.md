# Platform Spoof 0.1.6 · Unbound iOS

Versão experimental. Localiza GatewayConnectionStore e o módulo GatewaySocketSingleton por meio da API Metro do Unbound. Corrige avisos desatualizados e exibe a plataforma das sessões ativas lidas do SessionsStore. A seleção é persistente, com Desktop como padrão. Habilite "Aplicar no próximo IDENTIFY" para autorizar uma tentativa em uma nova sessão. Apenas o campo browser é alterado. OS, device, token, sessão, RESUME e demais mensagens permanecem originais. Não chama close, connect ou logout. O Discord pode rejeitar a identificação modificada. Não há garantia de mudança da sessão existente ou ausência de logout.

## Instalação
Plugins > + > Install from URL: https://raw.githubusercontent.com/lqqev/PlatformSpoof-Unbound/main/manifest.json . Confira a versão 0.1.6. Se houver cache, use o URL de commit publicado na conversa. A plataforma só muda quando o cliente envia um novo IDENTIFY e o servidor o aceita. Não force o encerramento da sessão para tentar mudar a plataforma.

## Diagnóstico
A opção Atualizar diagnóstico é somente leitura da conexão. O plugin salva até 60 eventos locais, mostra 16 recentes e permite compartilhamento manual. Não registra tokens, identificadores, URLs, motivos de fechamento ou conteúdo de mensagens. O SessionsStore apresenta as plataformas ativas de toda a conta, inclusive outros dispositivos. IDENTIFY_DESKTOP indica alteração local, CONNECTION_OPEN indica conexão aberta, CONNECTION_RESUMED indica retomada. Se ocorrer perda da autenticação observada pelo plugin, a seleção volta para Mobile e o teste fica desligado.

## Build
Código-fonte no ZIP v0.1.6. Com Bun instalado, execute npm ci --legacy-peer-deps, npm run build, npm test, npm run check e npx tsc --noEmit. Hospede dist/ com i18n/. Validação com simulações e carregamento do bundle, sem teste no iPhone real.

Referências: https://github.com/k1ng0p/PlatformSpoof e https://github.com/marioparaschiv/unbound. Plugin experimental independente. Alterações do cliente podem violar os termos do Discord.
