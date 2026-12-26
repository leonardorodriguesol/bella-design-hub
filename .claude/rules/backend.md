---
paths:
  - "backend/**"
  - "infra/sql/**"
---
# Backend
- Camadas: `Domain` (entidades), `Application` (requests e serviços), `Infrastructure` (EF Core), `Api` (controllers).
- Só Pedidos usa serviço de aplicação e repositório; os outros controllers usam `ApplicationDbContext` direto. Siga o padrão do módulo em que está mexendo.
- Validação de entrada nos requests, em `Application/Models/Requests`.
- Status HTTP: 200, 201, 204, 400 com mensagem em português e 404.
- Mudar rota, campo ou enum afeta o frontend: confira `frontend/src/api` e `frontend/src/types`.
- Mudança de entidade exige migration nova. Nunca edite migration que já existe; as migrations rodam sozinhas ao iniciar em desenvolvimento.
- Testes em `backend/tests/`, um projeto por camada. Os da API usam banco em memória, que não garante chaves estrangeiras; os de repositório usam SQLite.
