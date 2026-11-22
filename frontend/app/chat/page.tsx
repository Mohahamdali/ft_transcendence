"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useCurrentUser } from "@/components/use-current-user";
import { Avatar } from "@/components/ui";

type Contact = {
  id: number;
  username: string;
  is_online: boolean;
  room_name: string;
  last_message: {
    content: string;
    time: string;
    is_me: boolean;
  } | null;
};

type ChatMsg = {
  username: string;
  message: string;
  created_at?: string;
};

export default function ChatPage() {
  const { user, loading } = useCurrentUser();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [activeContact, setActiveContact] = useState<Contact | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [inputText, setInputText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [connected, setConnected] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadContacts = async () => {
    try {
      const res = await fetch("/api/chat/contacts/", { credentials: "same-origin" });
      if (res.ok) {
        const data: Contact[] = await res.json();
        setContacts(data);
        setErrorMessage(null);
        if (!activeContact && data.length > 0) {
          setActiveContact(data[0]);
        }
      } else {
        setErrorMessage("Impossible de charger les contacts.");
      }
    } catch {
      setErrorMessage("Erreur de connexion au serveur.");
    }
  };

  useEffect(() => {
    if (user) {
      loadContacts();
      const interval = setInterval(loadContacts, 8000);
      return () => clearInterval(interval);
    }
  }, [user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!user || !activeContact) return;

    setMessages([]);
    setConnected(false);

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/ws/chat/${activeContact.room_name}/`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "history" && Array.isArray(data.messages)) {
          setMessages(data.messages);
        } else if (data.type === "message") {
          const newMsg: ChatMsg = {
            username: data.username,
            message: data.message,
            created_at: data.created_at,
          };
          setMessages((prev) => [...prev, newMsg]);

          setContacts((prevContacts) =>
            prevContacts.map((c) =>
              c.id === activeContact.id
                ? {
                    ...c,
                    last_message: {
                      content: data.message,
                      time: data.created_at || "À l'instant",
                      is_me: data.username === user.username,
                    },
                  }
                : c
            )
          );
        }
      } catch {
        // Ignorer les trames corrompues silencieusement
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [user, activeContact?.room_name]);

  const sendMessage = (e: FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

    wsRef.current.send(JSON.stringify({ message: text }));
    setInputText("");
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <div className="rounded-3xl bg-white p-8 shadow-xl shadow-brand-900/10 ring-1 ring-brand-100">
          <h2 className="text-xl font-bold text-brand-900">Messagerie Connecta</h2>
          <p className="mt-2 text-sm text-slate-500">
            Connectez-vous pour voir vos messages privés.
          </p>
        </div>
      </div>
    );
  }

  const filteredContacts = contacts.filter((c) =>
    c.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <main className="mx-auto max-w-6xl p-2 sm:p-6">
      <div className="flex h-[80vh] overflow-hidden rounded-3xl bg-white shadow-2xl shadow-brand-900/10 ring-1 ring-brand-100">
        
        {/* Colonne de gauche : Liste des discussions */}
        <aside
          className={`w-full sm:w-80 md:w-96 flex flex-col border-r border-slate-100 bg-white ${
            activeContact ? "hidden sm:flex" : "flex"
          }`}
        >
          <div className="p-4 border-b border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <h1 className="text-xl font-bold text-brand-900">Discussions</h1>
              <span className="text-xs font-semibold px-2.5 py-1 bg-brand-50 text-brand-700 rounded-full">
                {contacts.filter((c) => c.is_online).length} en ligne
              </span>
            </div>
            <input
              type="text"
              placeholder="Rechercher sur Messenger..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl bg-slate-100 px-3.5 py-2 text-sm text-brand-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {errorMessage && (
              <p className="text-xs text-rose-500 mt-2">{errorMessage}</p>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-50">
            {filteredContacts.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-400">
                {contacts.length === 0
                  ? "Créez un autre compte pour tester le chat privé !"
                  : "Aucun contact correspondant."}
              </div>
            ) : (
              filteredContacts.map((contact) => {
                const isSelected = activeContact?.id === contact.id;
                return (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => setActiveContact(contact)}
                    className={`w-full flex items-center gap-3 p-3.5 text-left transition hover:bg-slate-50 ${
                      isSelected ? "bg-brand-50/70" : ""
                    }`}
                  >
                    <div className="relative">
                      <Avatar name={contact.username} className="h-12 w-12 text-base ring-2 ring-white" />
                      {contact.is_online && (
                        <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-brand-900 truncate">
                          {contact.username}
                        </span>
                        {contact.last_message && (
                          <span className="text-[11px] text-slate-400">
                            {contact.last_message.time}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {contact.last_message
                          ? `${contact.last_message.is_me ? "Vous : " : ""}${contact.last_message.content}`
                          : "Démarrer la discussion..."}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Colonne de droite : Fil de discussion */}
        <section
          className={`flex-1 flex-col bg-slate-50/40 ${
            activeContact ? "flex" : "hidden sm:flex"
          }`}
        >
          {activeContact ? (
            <>
              {/* En-tête de la discussion */}
              <header className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-100 shadow-sm">
                <div className="flex items-center gap-3">
                  {/* Bouton retour visible uniquement sur mobile */}
                  <button
                    type="button"
                    onClick={() => setActiveContact(null)}
                    className="sm:hidden text-brand-700 font-semibold text-sm mr-1"
                  >
                    ←
                  </button>
                  <div className="relative">
                    <Avatar name={activeContact.username} className="h-10 w-10 text-base" />
                    {activeContact.is_online && (
                      <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
                    )}
                  </div>
                  <div>
                    <h2 className="font-bold text-sm text-brand-900 leading-tight">
                      {activeContact.username}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {activeContact.is_online ? (
                        <span className="text-emerald-600 font-medium">Actif(ve) maintenant</span>
                      ) : (
                        "Hors ligne"
                      )}
                      {connected ? "" : " (reconnexion...)"}
                    </p>
                  </div>
                </div>
              </header>

              {/* Messages défilants */}
              <div className="flex-1 overflow-y-auto p-6 space-y-3">
                {messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <Avatar name={activeContact.username} className="h-16 w-16 text-2xl mb-2" />
                    <h3 className="font-bold text-brand-900">{activeContact.username}</h3>
                    <p className="text-xs text-slate-400 max-w-xs mt-1">
                      Vous êtes connectés sur Connecta. Envoyez-lui votre premier message !
                    </p>
                  </div>
                ) : (
                  messages.map((m, idx) => {
                    const isMe = m.username === user.username;
                    return (
                      <div
                        key={idx}
                        className={`flex items-end gap-2 ${isMe ? "justify-end" : "justify-start"}`}
                      >
                        {!isMe && (
                          <Avatar name={m.username} className="h-7 w-7 text-xs flex-shrink-0" />
                        )}
                        <div
                          className={`max-w-xs sm:max-w-md px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                            isMe
                              ? "bg-brand-500 text-white rounded-br-xs shadow-md shadow-brand-500/10"
                              : "bg-white text-slate-800 rounded-bl-xs shadow-sm border border-slate-100"
                          }`}
                        >
                          <p className="break-words">{m.message}</p>
                          {m.created_at && (
                            <span
                              className={`block text-[10px] mt-1 text-right ${
                                isMe ? "text-blue-100" : "text-slate-400"
                              }`}
                            >
                              {m.created_at}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Champ d'envoi */}
              <form onSubmit={sendMessage} className="p-4 bg-white border-t border-slate-100 flex items-center gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Écrivez un message..."
                  className="flex-1 rounded-full bg-slate-100 px-5 py-2.5 text-sm text-brand-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className="rounded-full bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand-500/25 transition hover:bg-brand-600 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Envoyer
                </button>
              </form>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <div className="h-16 w-16 rounded-full bg-brand-50 flex items-center justify-center text-brand-600 mb-3 text-2xl font-bold">
                💬
              </div>
              <h2 className="text-lg font-bold text-brand-900">Vos messages</h2>
              <p className="text-xs text-slate-500 max-w-xs mt-1">
                Sélectionnez un contact pour commencer à discuter.
              </p>
            </div>
          )}
        </section>

      </div>
    </main>
  );
}
