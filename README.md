# Platform Spoof — 0.1.3 (experimental)

Plugin de presença para Unbound no Discord iOS, inspirado por [k1ng0p/PlatformSpoof](https://github.com/k1ng0p/PlatformSpoof).

## Instalação

No Discord, abra Plugins > + > Install from URL e cole:

https://raw.githubusercontent.com/lqqev/PlatformSpoof-Unbound/main/manifest.json

Ative o plugin; Desktop é o padrão. Para mudar o modo, use as configurações do plugin e feche completamente/reabra o Discord.

## Alterações de segurança da versão 0.1.3

- Restaura os três campos de plataforma (os, browser e device) do modo Desktop da v0.1.1, somente no IDENTIFY (opcode 2).
- Não força reconexão, não altera sessionId, seq, token, status, chats ou outros pacotes. O painel exibe se um IDENTIFY foi alterado, se houve RESUME ou se o Gateway não foi localizado.
- Se perceber uma transição de autenticado para desautenticado, muda a configuração persistente para Mobile.
- Se o Discord continuar voltando à tela de login, desative o plugin e use a identidade original. A alteração de presença é experimental e o servidor pode rejeitar a identificação. Como a v0.1.1 causava logout, a versão 0.1.3 deve ser testada com cautela. Não é possível garantir a estabilidade.

## Validação

O bundle JS e Hermes (bytecode 98) foi compilado e oito testes passaram, incluindo o bundle real, status e outras mensagens preservadas, ausência de reconexões forçadas e fallback em perda de autenticação simulada. O comportamento real no iPhone ainda precisa ser verificado.

Para reconstruir: instale Bun, execute `npm ci --legacy-peer-deps`, `npm run build`, `npm test`, `npm run check` e `npx tsc --noEmit`. Hospede a pasta dist completa, inclusive i18n.

Projeto experimental independente, sem afiliação ao Discord ou Unbound. Modificações não oficiais podem violar os termos do Discord. Fonte completa no ZIP e licença no repositório. Referência do SDK: https://github.com/marioparaschiv/unbound.
