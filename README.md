# AltoAcesso

**Protótipo acadêmico de uma plataforma web para acompanhamento de solicitações de medicamentos de alto custo.**

## Sobre o projeto

O AltoAcesso foi concebido para facilitar a consulta de informações, a organização de documentos e o acompanhamento de etapas relacionadas à solicitação e à renovação de medicamentos de alto custo fornecidos pelo SUS (CEAF).

O projeto busca explorar soluções que, futuramente, possam contribuir para reduzir deslocamentos, filas e dificuldades enfrentadas por pacientes e cuidadores. **A versão atual é uma demonstração acadêmica 100% front-end de interface e fluxos de uso, não um serviço de saúde em operação.**

## Público-alvo

- **Cidadãos/pacientes:** pessoas que precisam acompanhar solicitações e renovações de medicamentos.
- **Médicos:** profissionais que, no protótipo, podem visualizar solicitações, registrar decisões e preparar rascunhos de prescrições.
- **Cuidadores:** pessoas que auxiliam pacientes no acompanhamento de seus processos.

## Funcionalidades do protótipo

- **Login demonstrativo por perfil:** cidadão com CPF e senha; médico com número do CRM e senha. A UF do CRM é informada no cadastro. O acesso é simulado e **não autentica a identidade do usuário**.
- **Cadastro em etapas:** formulários com máscaras, seletor acessível de UF e validações no navegador.
- **Painéis por perfil:** navegação e informações apresentadas conforme o perfil selecionado.
- **Solicitações:** consulta, filtros combinados por nome/CPF, período e status, acompanhamento de registros de exemplo ou salvos localmente e **exportação em CSV** das linhas visíveis.
- **Documentos:** inclusão, visualização, download e exclusão de arquivos (PDF, JPG ou PNG de até 750 KB) compatíveis com os limites de armazenamento do navegador.
- **Análise médica demonstrativa:** aprovação, solicitação de correção ou recusa com justificativa obrigatória, com atualização de status sincronizada entre abas no mesmo navegador.
- **Renovação:** fluxo demonstrativo para consultar ou iniciar uma solicitação de renovação com código do médico e/ou anexo.
- **Prescrições:** preenchimento de rascunho, inclusão de imagem de assinatura (PNG ou JPG de até 300 KB) e visualização em modelo A4 para impressão ou salvamento em PDF pelo navegador. **Não constitui prescrição médica válida nem assinatura digital certificada.**
- **Alertas e barra contextual:** informações de prazos e contadores de pendências por perfil, calculados a partir dos dados disponíveis localmente.
- **Recuperação de acesso:** interface demonstrativa, sem envio real de SMS ou e-mail.
- **Interface responsiva e acessível:** adaptação para computadores, tablets e celulares (320 px a 1440 px), navegação por teclado, foco visível e regiões `aria-live`.

## Tecnologias utilizadas

- HTML5 semântico
- CSS3 (variáveis, Flexbox, Grid, media queries e `@media print`)
- JavaScript puro (ES6+, DOM, eventos, Constraint Validation API e `FileReader`)
- `localStorage` e `sessionStorage` para simulações e armazenamento local

**Não utiliza** back-end, banco de dados remoto, frameworks JavaScript nem integrações com Gov.br, SUS ou conselhos profissionais.

## Como executar

### Acesso online (GitHub Pages)

Caso a publicação esteja ativa no repositório, acesse diretamente:

- `https://nauang.github.io/AltoAcesso/`

### Execução local

1. Clone o repositório:

   ```bash
   git clone https://github.com/nauang/AltoAcesso.git
   cd AltoAcesso
   ```

2. Na pasta do projeto, inicie um servidor HTTP local:

   ```bash
   python3 -m http.server 8000
   ```

3. Abra `http://localhost:8000/` no navegador.

Não há dependências a instalar nem etapa de compilação.

### Dados fictícios para teste

- **Cidadão:** CPF `987.654.321-11` (paciente de exemplo Antônio Carlos Souza) e qualquer senha com 8 ou mais caracteres.
- **Médico:** qualquer número de CRM com 1 a 8 dígitos (ex.: `123456`) e qualquer senha com 8 ou mais caracteres.

## Estrutura principal

```text
AltoAcesso/
├── index.html        # Entrada e login demonstrativo
├── assets/icons/     # Ícones SVG utilizados na interface
├── pages/            # Telas do sistema (9 páginas)
├── scripts/          # Lógica JavaScript modular (6 arquivos)
├── styles/           # Estilos CSS (4 arquivos)
├── docs/             # Registros, exemplos e roteiro de testes
└── README.md
```

## Limitações e cuidados

- Os registros e anexos locais **não são compartilhados entre dispositivos** e podem ser perdidos ao limpar os dados do navegador.
- Os perfis e as decisões sobre solicitações são **simulados**. Não há validação real de CPF, CRM, identidade ou autorização profissional.
- Não existe emissão de protocolo oficial, integração com serviços públicos, envio de notificações remotas ou assinatura digital com validade jurídica.
- **Utilize somente dados e documentos fictícios nos testes.** O protótipo não oferece as proteções necessárias para armazenar informações reais de saúde.

## Objetivos de Desenvolvimento Sustentável (ODS)

O projeto se relaciona, como proposta de impacto futuro, aos seguintes ODS:

| ODS | Descrição |
|---|---|
| **3** | Saúde e Bem-Estar |
| **9** | Indústria, Inovação e Infraestrutura |
| **10** | Redução das Desigualdades |
| **16** | Paz, Justiça e Instituições Eficazes |

**Impacto social pretendido:** facilitar o acompanhamento dos processos, reduzir barreiras de acesso à informação e apoiar pacientes, idosos, pessoas com deficiência e cuidadores.

## Equipe de desenvolvimento

- Yago Feliciano de Miranda Soardi
- Nauan Gomes de Lima
- Rodrigo Eiji de Paula Taniguti
- Carlos Augusto Alves Reis

## Disciplina

- **Curso:** Engenharia da Computação (PUC-Campinas)
- **Disciplina:** PI: Desenvolvimento de Sistemas Web
- **Código:** 218040
- **Turma:** 101
- **Professor:** Fernando Luiz de Almeida Silveira
