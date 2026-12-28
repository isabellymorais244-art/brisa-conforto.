# Brisa & Conforto — loja e painel integrados

## O que está conectado
- Loja pública servida pelo mesmo aplicativo Node.js.
- Catálogo público consulta `/api/products` e lê o banco SQLite.
- Painel administrativo protegido em `/admin/login`.
- Cadastro, edição, ativação e exclusão de produtos no painel.
- Pedidos registrados no banco; o total é calculado no servidor.
- Estoque validado e reduzido quando um pedido é registrado.
- Pedido permanece com pagamento pendente; não há cobrança Pix nem confirmação automática.

## Instalação local
Requisitos: Node.js 20+ e npm.
1. Extraia o ZIP.
2. Copie `.env.example` para `.env`.
3. Configure `ADMIN_USER`, `ADMIN_PASSWORD` (mínimo 12 caracteres), `SESSION_SECRET` (valor longo e aleatório) e `WHATSAPP` (DDI+DDD+número, somente dígitos).
4. No terminal, dentro da pasta do projeto, execute `npm install`.
5. Execute `npm start`.
6. Loja: `http://localhost:3000`. Painel: `http://localhost:3000/admin/login`.
O arquivo `brisa.sqlite` é criado automaticamente.

## Antes de publicar
Este é um pacote integrado inicial para teste, não uma loja pronta para receber pagamentos reais. Antes de expor na internet, faça revisão técnica e implemente HTTPS, armazenamento persistente de sessões, proteção CSRF, limitação de tentativas de login, validação adicional, backups e monitoramento. Use hospedagem compatível com Node.js e armazenamento persistente. Não publique `.env`.
O Pix continua manual. O pedido é gravado como pendente e precisa ser confirmado fora do sistema.
O catálogo desta versão começa vazio porque os arquivos enviados nesta conversa foram o site inicial e o painel; o ZIP com o catálogo Ventisol de 64 produtos não foi enviado aqui. Cadastre os produtos no painel ou envie o ZIP do catálogo para importação.
