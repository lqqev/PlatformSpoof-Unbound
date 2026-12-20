# Platform Spoof 0.1.5 · Unbound iOS

Esta versão remove o botão de renovação e não chama close ou connect. O modo inicial é diagnóstico. A plataforma selecionada só é aplicada se o usuário habilitar o teste experimental para o próximo IDENTIFY autenticado. O teste pode causar logout. A retomada RESUME não é alterada e pode manter o indicador Mobile. Nenhuma garantia de presença Desktop.

## Instalação
Cole https://raw.githubusercontent.com/lqqev/PlatformSpoof-Unbound/main/manifest.json em Plugins > + > Install from URL. Confira a versão exibida. Evite versões anteriores que forçam reconexão.

## Diagnóstico
O painel mostra até 16 linhas e permite compartilhar até 60 eventos locais com tempo em milissegundos desde START. LOGOUT ou AUTH_LOST registram perda de login, sem determinar o motivo. CLOSE registra apenas o código numérico quando o transporte está acessível. NO_CLOSE_WATCH indica que esse código pode faltar. IDENTIFY_DESKTOP indica alteração local. RESUME_SENT registra tentativa de retomada. CONNECTION_RESUMED depende de o aplicativo emitir esse evento. Eventos de conexões diferentes podem se sobrepor. O registro não inclui tokens, identificadores, motivos de fechamento, URLs ou conteúdo de mensagens. O compartilhamento é manual. Limpar log apaga o histórico local do plugin. A versão anterior não gravava o histórico.

## Build
Código-fonte no ZIP v0.1.5. Com Bun instalado, execute npm ci --legacy-peer-deps, npm run build, npm test, npm run check e npx tsc --noEmit. Hospede dist/ com i18n/. Testes com simulações, sem validação no aparelho real.

Referências: https://github.com/k1ng0p/PlatformSpoof e https://github.com/marioparaschiv/unbound. Plugin experimental independente. Alterações de cliente podem violar os termos do Discord.
