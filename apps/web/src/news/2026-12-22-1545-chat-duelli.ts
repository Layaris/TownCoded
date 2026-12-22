import type { Release } from '../changelog';

export default {
  id: '2026-12-22-chat-in-duels',
  date: '2026-12-22',
  en: {
    title: 'The chat works during the duels too',
    items: [
      'Write while you fight: Enter on the computer, the round chat button on the phone. The keys you type never become blows.',
      'Messages no longer get lost: write two in a row and they leave one after the other. The chat is there on the final card and in the games too.',
    ],
  },
  it: {
    title: 'La chat funziona anche nei duelli',
    items: [
      'Scrivi mentre combatti: Invio sul computer, il tasto rotondo della chat sul telefono. Le lettere che scrivi non diventano mai colpi.',
      'I messaggi non si perdono più: se ne scrivi due di fila partono uno dopo l’altro. La chat c’è anche sulla scheda finale e nei giochi.',
    ],
  },
} satisfies Release;
