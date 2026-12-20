# Platform Spoof — 0.1.0 (experimental)

Plugin experimental para Unbound em React Native, destinado ao Discord no iOS.

## Funções

- Desktop (Windows): padrão, altera a plataforma informada no IDENTIFY.
- Mobile (original): mantém a identificação normal do iPhone, sem fingir Android.
- Web (Chrome): informa uma identidade de navegador.
- Preferência persistente pelo sistema de configurações do Unbound.
- Reconexão automática após mudança (verificação a cada 1,5 s; intervalo mínimo de 5 s entre tentativas) e botão manual.
- Desfaz os patches ao desativar. Pode ser necessário fechar e reabrir Discord para restaurar a presença original.

## Instalar diretamente por URL

Cole este link em Discord > Plugins > + > Install from URL:

https://raw.githubusercontent.com/lqqev/PlatformSpoof-Unbound/main/manifest.json

Ative o plugin. Desktop é o padrão. O arquivo ZIP contém o projeto-fonte completo e a licença.

## Instalação alternativa local

O Unbound instala plugins a partir da URL do **manifesto compilado**.
A pasta `dist/` deste pacote já é a saída oficial do CLI.
Não use a URL do ZIP ou do manifesto da raiz do projeto.

Opção A — computador e iPhone na mesma rede:
1. Extraia o ZIP no computador.
2. Abra o terminal na pasta PlatformSpoof e execute:
   `python3 -m http.server 8080 --bind 0.0.0.0 --directory dist`
   No Windows, use `py -m http.server 8080 --bind 0.0.0.0 --directory dist`.
3. Descubra o endereço IP local (Windows: ipconfig; macOS/Linux: configurações de rede).
4. Abra no Safari do iPhone `http://IP-DO-COMPUTADOR:8080/manifest.json`.
   Se não abrir, confira Wi-Fi e firewall. Não exponha a porta à internet.
5. No Discord, abra Configurações > Plugins > + > Install from URL.
6. Cole a URL do passo 4. Ative Platform Spoof. Abra as configurações do plugin.
7. Se o iOS/Unbound recusar HTTP local, use a opção B ou o debugger abaixo.

Opção B — servidor HTTPS autorizado:
Hospede **todo o conteúdo** de dist/ junto, preservando i18n/ e os nomes dos arquivos.
Cole a URL HTTPS de manifest.json no Unbound. A versão do GitHub está disponível no link acima.

Opção C — desenvolvimento:
No computador, instale Bun e as dependências (`npm ci --legacy-peer-deps`).
Execute `bunx @unbound-app/debugger`. Ative Developer Mode e Enable Debugger no iPhone, informe o endereço LAN impresso, reinicie o Discord e execute `bunx @unbound-app/cli debug push lq.platform-spoof` na raiz deste projeto. A versão atual do CLI também permite o push pelo nome do addon.

## Verificar o funcionamento real
1. Desconecte outras sessões do Discord, se possível, para não misturar os indicadores.
2. Ative o plugin e selecione Desktop. Aguarde a conexão; confira a presença a partir de outra conta/dispositivo.
3. Troque para Web e então Mobile; repita o teste.
4. Se a presença não mudar, pressione Reconnect Gateway ou feche/reabra o Discord.
5. Caso continue igual, envie a versão do Discord, Unbound e as linhas do log do Platform Spoof (não envie tokens ou pacotes IDENTIFY).
   Mensagens esperadas: "Gateway socket hook installed." e "IDENTIFY rewritten for desktop".
   A segunda comprova apenas que o pacote foi modificado, não a aceitação do servidor.
6. Se uma conexão falhar, desative o plugin, reinicie o Discord ou use Recovery Mode.

## Build / validação
- SDK @unbound-app/api 1.3.2.
- CLI @unbound-app/cli 3.6.3.
- `npm ci --legacy-peer-deps`
- `npm run build` (Rollup oficial, com Bun disponível para a CLI)
- `npm test`
- `npm run check -- --types`
- 7 testes passaram: formatos do IDENTIFY, imutabilidade, ausência de alterações no RESUME, valores desktop/web/mobile, ciclo de vida com SDK falso, preferência e reconexão simulada.
- Build, manifesto e TypeScript validados. Bundle JS e Hermes compilado (versão bytecode 98).
- O Gateway real de um iPhone não foi acessado. O formato exato do send e os campos de sessão do Discord são privados e sujeitos a alteração; caso não correspondam, o plugin tenta preservar a operação normal e registra aviso. Não há garantia de presença Desktop efetiva nem de reconexão em todas as versões.
- A alteração é visual/protocolar: não transforma a interface mobile em desktop.
- Modificações não oficiais do Discord podem violar seus termos de serviço.

## Referências e atribuição
- https://github.com/k1ng0p/PlatformSpoof — referência conceitual dos três campos de plataforma, IDENTIFY e nova sessão; crédito ao autor original k1ng_op no manifesto. Este port independente não é afiliado nem aprovado pelo autor.
- https://github.com/marioparaschiv/unbound — fonte da API e do SDK.
- packages/client/src/diagnostics/gateway.ts — lookup mobile do GatewayConnectionStore.
- packages/client/src/builtins/gateway-reconnect.ts — mecanismos de reconexão mobile.
- packages/client/src/addons/addons.ts — resolução de main relativo ao URL do manifesto.
- https://unbound.rip/docs/developer/plugins/settings — configurações e persistência.
- https://unbound.rip/docs/user/marketplace — instalação por URL.
