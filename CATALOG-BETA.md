# Catálogo Lethe — CAT-01 a CAT-10

## Escopo do Beta (gratuito, sem monetização)
O aplicativo usa a API autenticada do Lethe. Open Library é a fonte principal; BrasilAPI, limitada a ISBNs brasileiros e aos provedores CBL/Mercado Editorial, complementa ISBNs. Google Books é um fallback opcional quando não há resultados da fonte principal ou ela falha, mediante habilitação explícita. Não há serviço pago, SDK de publicidade, assinatura ou compra incorporada neste trabalho.

## Backlog
- CAT-01: módulo NestJS /catalog/search, /catalog/isbn/:isbn, /catalog/editions e /catalog/cover.
- CAT-02: adaptador Google Books, chave exclusiva no backend, pesquisa em português primeiro; resultados exibidos na ordem recebida, atribuição e link por resultado. Desativado até configuração e homologação visual.
- CAT-03: fallback de fonte; não confundir indisponibilidade de todos os provedores com busca vazia.
- CAT-04: capas HTTPS com identidade de edição/ISBN/obra; recuperação sem misturar edições; prazo de espera menor no mobile. Provedor pode não ter imagem.
- CAT-05: cache do gateway em memória de até 500 entradas, 5 minutos para resposta positiva e 30 segundos para vazia; compartilhamento de requisições concorrentes iguais. Não há persistência de respostas Google Books nem cache de imagens Google no expo-image. Nenhuma nova migration: priorizamos cache efêmero em uma instância no Beta, sem ampliar o custo do MySQL. Em várias instâncias, avaliar cache distribuído e limites globais antes de escalar.
- CAT-06: verificação ISBN-10/13 (dígito verificador), conversão canônica, deduplicação de edições OL por ISBN/identificador; chaves Google não são usadas como OLID. Não alteramos os identificadores já gravados.
- CAT-07: BrasilAPI apenas para ISBNs 97865/97885; consulta dos provedores brasileiros, sem encadear Google ou Open Library pelo serviço intermediário.
- CAT-08: preferência por pt-BR quando há informação explícita; português em seguida, demais idiomas preservados. ISBN brasileiro não comprova idioma. Google usa langRestrict=pt e procura sem filtro caso não haja resultado.
- CAT-09: timeout upstream 3,2s por chamada, espaçamento para respeitar o limite do Open Library (1 rps anônimo ou até 3 identificado); fila limitada, máximo 3 chamadas ativas por provedor, circuito de 30s após falhas sucessivas e 429 respeitando Retry-After limitado a 5 minutos. Limite de 40 requisições/minuto por cliente no gateway.
- CAT-10: endpoint protegido de snapshot inclui contadores desde o início do processo, falhas, 429, cache, requisições bloqueadas, p95 das últimas 100 chamadas e estado por provedor. Painel exibe em Eventos. Sem conteúdo de consulta, chave ou dados de conta nas métricas.

## Configuração e homologação
No Northflank, configure CATALOG_CONTACT_EMAIL com um e-mail de suporte válido. Não habilite Google até confirmar a chave, o aviso de privacidade, canal para remoção de conteúdo e a atribuição visual oficial em todas as superfícies onde houver conteúdo do Google. O Lethe não será monetizado; a gratuidade do aplicativo não elimina obrigações de termos, marca, privacidade, quota e remoção. O operador precisa confirmar as condições do projeto Google Cloud antes de habilitar (não há autorização para criar recursos pagos).

Variáveis opcionais no servidor:
- CATALOG_CONTACT_EMAIL (e-mail de contato do projeto)
- CATALOG_GOOGLE_ENABLED=false (alterar para true somente após homologação)
- GOOGLE_BOOKS_API_KEY (secret restrito à Books API, nunca no mobile)

Documentação:
- https://openlibrary.org/developers/api
- https://developers.google.com/books/terms
- https://developers.google.com/books/branding
- https://developers.google.com/books/docs/v1/using
- https://brasilapi.com.br/docs

Ordem de publicação: validar testes locais, publicar backend, conferir /api/ready e GET autenticado /api/catalog/search?q=..., depois gerar APK de preview no EAS. Reiniciar o painel local para receber novos campos. O APK novo depende desses endpoints; não distribuir antes do deploy. O APK atual continua funcionando com o método legado.

## Critérios de aceite externo
Verificar em Android físico: buscas comuns e raras, ISBN brasileiro e estrangeiro, seleção de edição distinta, capas faltantes, internet lenta, erro 429, rede offline, atualização em Clubes e Explorar, login e logout. Comparar tempos reais (p95) do painel; não confundir tempo da API de metadados com download de imagem. Google permanece desabilitado enquanto não houver chave e verificação visual da marca/links e de retenção de metadados escolhidos pelo leitor. Testes automatizados usam respostas simuladas; não são prova de disponibilidade externa.
