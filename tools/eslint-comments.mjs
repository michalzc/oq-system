/**
 * ESLint rules for comments. A comment naming a ticket describes a plan or a history, and goes stale when the ticket is
 * done: it should say what the code does and why. Ticket IDs belong in commits and in `backlog/`.
 */
const TICKET = /\bOQ-\d+\b/;

export default {
  rules: {
    'no-ticket-ids': {
      meta: {
        type: 'suggestion',
        messages: {
          ticket: 'Describe the behaviour instead of naming {{id}}: the comment goes stale with the ticket.',
        },
        schema: [],
      },
      create: (context) => ({
        Program() {
          for (const comment of context.sourceCode.getAllComments()) {
            const [id] = TICKET.exec(comment.value) ?? [];
            if (id) context.report({ loc: comment.loc, messageId: 'ticket', data: { id } });
          }
        },
      }),
    },
  },
};
