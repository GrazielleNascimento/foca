---
sidebar_position: 2
---

# Spec: login e tarefas

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| TAR-01 | Quando uma pessoa se cadastrar com e-mail e senha válidos, o sistema deve criar a conta e abrir a lista de tarefas. | e2e |
| TAR-02 | Se uma requisição a rotas privadas chegar sem sessão válida, então o sistema deve responder 401. | rota |
| TAR-03 | Quando um usuário logado criar uma tarefa com título, matéria e prazo válidos, o sistema deve salvá-la vinculada a ele e exibi-la na lista. | e2e, rota |
| TAR-04 | Se um usuário tentar ler, alterar ou excluir uma tarefa de outro usuário, então o sistema deve responder 404 sem alterar nada. | rota (autorização) |
| TAR-05 | Se o título estiver vazio ou o prazo for inválido, então o sistema deve responder 400 e o formulário deve mostrar a mensagem no campo. | e2e, rota |
| TAR-06 | Quando o usuário mudar o status de uma tarefa, o sistema deve salvar o novo status e atualizar a lista sem recarregar a página. | e2e |
| TAR-07 | Enquanto a API não responder, o front deve mostrar um estado de carregamento e, após 90 segundos, uma mensagem de erro com opção de tentar de novo. | unitário (front) |
| TAR-08 | O sistema deve salvar datas em UTC e exibi-las no fuso do usuário. | unitário |
| TAR-09 | Quando a pessoa abrir a lista de matérias, o sistema deve mostrar as matérias dela, cada uma com nome e cor. | e2e |
| TAR-10 | Quando a pessoa acionar Nova matéria, o sistema deve abrir um formulário com campo de nome e campo de cor livre, que aceite seletor e valor hexadecimal digitado, ambos operáveis pelo teclado. | componente |
| TAR-11 | Quando a pessoa salvar uma matéria com nome preenchido, o sistema deve salvá-la vinculada a ela e exibi-la na lista. | e2e, rota |
| TAR-12 | Se o nome da matéria estiver vazio, então o sistema deve responder 400 e o formulário deve mostrar a mensagem no campo. | e2e, rota |
| TAR-13 | Se a matéria pertencer a outro usuário, então o sistema deve responder 404 sem alterar nada. | rota (autorização) |
