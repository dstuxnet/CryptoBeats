import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './supabaseClient';
import './Messages.css';

export default function Messages({ session, onGoToUser }) {
  const [conversations, setConversations] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [typingUser, setTypingUser] = useState(null); // Estado para "Escribiendo..."
  
  // Estados para el modal de eliminar
  const [messageToDelete, setMessageToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const channelRef = useRef(null);
  const MAX_CHARS = 500;

  // 1. Cargar conversaciones
  useEffect(() => {
    const fetchConversations = async () => {
      if (!session?.user?.id) return;
      
      // Asegúrate de que la tabla conversations tenga los campos correctos
      const { data, error } = await supabase
        .from('conversations')
        .select(`
          *,
          user1:user1_id (id, username, avatar_url),
          user2:user2_id (id, username, avatar_url)
        `)
        .or(`user1_id.eq.${session.user.id},user2_id.eq.${session.user.id}`)
        .order('last_message_at', { ascending: false });

      if (!error && data) {
        const formatted = data.map(conv => {
          const isUser1 = conv.user1_id === session.user.id;
          return {
            ...conv,
            otherUser: isUser1 ? conv.user2 : conv.user1
          };
        });
        setConversations(formatted);
      }
      setLoading(false);
    };

    fetchConversations();
  }, [session]);

  // 2. Cargar mensajes, marcar como leídos y suscribirse a Realtime
  useEffect(() => {
    if (!activeChat) return;

    const fetchMessages = async () => {
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', activeChat.id)
        .order('created_at', { ascending: true });
        
      if (data) {
        setMessages(data);
        scrollToBottom();
        
        // MARCAR COMO LEÍDOS los mensajes recibidos
        const unreadIds = data.filter(m => m.sender_id !== session.user.id && !m.read).map(m => m.id);
        if (unreadIds.length > 0) {
          await supabase.from('messages').update({ read: true }).in('id', unreadIds);
        }
      }
    };

    fetchMessages();

    // SUSCRIPCIÓN A TIEMPO REAL (Mensajes y "Escribiendo...")
    const channel = supabase.channel(`chat_room_${activeChat.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${activeChat.id}` }, payload => {
        setMessages(prev => [...prev, payload.new]);
        scrollToBottom();
        // Si el mensaje es del otro usuario, marcarlo como leído inmediatamente
        if (payload.new.sender_id !== session.user.id) {
           supabase.from('messages').update({ read: true }).eq('id', payload.new.id);
        }
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${activeChat.id}` }, payload => {
        // Eliminar el mensaje de la lista local si el otro usuario lo borra
        setMessages(prev => prev.filter(m => m.id !== payload.old.id));
      })
      .on('broadcast', { event: 'typing' }, payload => {
        // Si el otro usuario está escribiendo
        if (payload.payload.userId !== session.user.id) {
          setTypingUser(payload.payload.username);
        }
      })
      .subscribe();

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeChat, session.user.id]);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  // 3. Enviar mensaje (Con lógica de primera vez y broadcast de typing)
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeChat || sending) return;
    if (newMessage.length > MAX_CHARS) return;

    setSending(true);
    const messageContent = newMessage.trim();
    setNewMessage('');

    try {
      const { error: msgError } = await supabase.from('messages').insert({
        conversation_id: activeChat.id,
        sender_id: session.user.id,
        content: messageContent,
        read: false // El mensaje nace sin leer
      });

      if (msgError) throw msgError;

      // Actualizar conversación
      const isReceiver = activeChat.otherUser.id !== session.user.id;
      const updates = { 
        last_message_at: new Date().toISOString(),
        ...(isReceiver ? { status: 'accepted' } : {}) 
      };

      await supabase.from('conversations').update(updates).eq('id', activeChat.id);

      if (isReceiver && activeChat.status === 'pending') {
        setActiveChat(prev => ({ ...prev, status: 'accepted' }));
        setConversations(prev => prev.map(c => c.id === activeChat.id ? { ...c, status: 'accepted' } : c));
      }

    } catch (error) {
      console.error("Error enviando mensaje:", error);
      alert("No se pudo enviar el mensaje.");
    } finally {
      setSending(false);
    }
  };

  // 4. Manejar "Escribiendo..." (Broadcast)
  const handleTyping = (e) => {
    setNewMessage(e.target.value.slice(0, MAX_CHARS));

    // Emitir evento de que estamos escribiendo
    if (channelRef.current && session?.user?.id) {
      channelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: session.user.id, username: session.user.user_metadata?.username }
      });

      // Limpiar el temporizador anterior
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      
      // Dejar de mostrar "escribiendo" después de 2 segundos de inactividad
      typingTimeoutRef.current = setTimeout(() => {
        // Opcional: Podrías enviar un broadcast para decir que dejó de escribir
      }, 2000);
    }
  };

  // Efecto para ocultar el indicador de "escribiendo" después de 2 segundos
  useEffect(() => {
    if (typingUser) {
      const timer = setTimeout(() => setTypingUser(null), 2000);
      return () => clearTimeout(timer);
    }
  }, [typingUser]);

  // 5. Eliminar mensaje
  const confirmDeleteMessage = async () => {
    if (!messageToDelete) return;
    setDeleting(true);
    try {
      await supabase.from('messages').delete().eq('id', messageToDelete.id);
      // Si el mensaje estaba en la lista, quitarlo de inmediato
      setMessages(prev => prev.filter(m => m.id !== messageToDelete.id));
      setMessageToDelete(null);
    } catch (error) {
      console.error("Error al borrar mensaje:", error);
      alert("No se pudo borrar el mensaje.");
    } finally {
      setDeleting(false);
    }
  };

  // Lógica para saber si el usuario puede enviar mensaje (Solo 1 si es solicitud)
  const canSendMessage = () => {
    if (!activeChat) return false;
    if (activeChat.status === 'accepted') return true;
    const myMessages = messages.filter(m => m.sender_id === session.user.id);
    return myMessages.length === 0;
  };

  if (loading) return <div style={{ color: 'white', textAlign: 'center', marginTop: '100px' }}>Cargando mensajes...</div>;

  return (
    <div className="messages-page animate-page-fade">
      
      {/* MODAL DE ELIMINAR MENSAJE */}
      {messageToDelete && (
        <div className="modal-overlay animate-fade-in">
          <div className="modal-content animate-pop-in">
            <div className="modal-icon danger-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </div>
            <h3>¿Eliminar mensaje?</h3>
            <p>Esta acción no se puede deshacer.</p>
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setMessageToDelete(null)} disabled={deleting}>Cancelar</button>
              <button className="btn-confirm-danger" onClick={confirmDeleteMessage} disabled={deleting}>
                {deleting ? 'Borrando...' : 'Sí, eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SIDEBAR DE CHATS */}
      <div className="chats-sidebar animate-slide-right">
        <div className="chats-header">Mensajes</div>
        <div className="chats-list">
          {conversations.length === 0 && (
            <div style={{ padding: '20px', color: '#a1a1aa', textAlign: 'center', fontSize: '14px' }}>
              No tienes conversaciones aún.
            </div>
          )}
          {conversations.map(conv => (
            <div 
              key={conv.id} 
              className={`chat-item animate-slide-up ${activeChat?.id === conv.id ? 'active' : ''}`}
              onClick={() => setActiveChat(conv)}
            >
              <div className="chat-avatar">
                {conv.otherUser?.avatar_url ? (
                  <img src={conv.otherUser.avatar_url} alt="Avatar" />
                ) : (
                  conv.otherUser?.username?.charAt(0).toUpperCase() || '?'
                )}
              </div>
              <div className="chat-info">
                <div className="chat-name">{conv.otherUser?.username || 'Usuario'}</div>
                <div className="chat-preview">
                  {conv.status === 'pending' ? 'Solicitud de mensaje' : 'Clic para abrir'}
                </div>
              </div>
              {/* PUNTO ROJO DE NO LEÍDO */}
              {conv.status === 'pending' && conv.user2_id === session.user.id && (
                <div className="unread-dot"></div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* VENTANA DE CHAT */}
      <div className="chat-window animate-fade-in">
        {activeChat ? (
          <>
            <div className="chat-window-header">
              <div 
                className="chat-avatar" 
                style={{ width: '40px', height: '40px', fontSize: '16px', cursor: 'pointer' }}
                onClick={() => onGoToUser(activeChat.otherUser.id)}
                title="Ver perfil"
              >
                {activeChat.otherUser?.avatar_url ? (
                  <img src={activeChat.otherUser.avatar_url} alt="Avatar" />
                ) : (
                  activeChat.otherUser?.username?.charAt(0).toUpperCase() || '?'
                )}
              </div>
              <div>
                <div style={{ fontWeight: '600', fontSize: '16px' }}>{activeChat.otherUser?.username}</div>
                {/* SE ELIMINÓ EL TEXTO "EN LÍNEA" */}
              </div>
            </div>

            <div className="chat-messages-area">
              
              {/* AVISO DE SOLICITUD PENDIENTE */}
              {activeChat.status === 'pending' && activeChat.user1_id === session.user.id && (
                <div className="pending-request-notice animate-slide-up">
                  Has enviado una solicitud. Espera a que <b>{activeChat.otherUser?.username}</b> responda para seguir chateando.
                </div>
              )}

              {messages.map((msg, index) => {
                const isMine = msg.sender_id === session.user.id;
                return (
                  <div key={msg.id || index} className={`message-wrapper ${isMine ? 'sent' : 'received'} animate-message`}>
                    <div className={`message-bubble ${isMine ? 'sent' : 'received'}`}>
                      {msg.content}
                    </div>
                    
                    {/* BOTE DE BASURA (Solo en mensajes propios) */}
                    {isMine && (
                      <button 
                        className="delete-msg-btn" 
                        onClick={() => setMessageToDelete(msg)}
                        title="Eliminar mensaje"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                      </button>
                    )}
                  </div>
                );
              })}

              {/* INDICADOR DE ESCRIBIENDO */}
              {typingUser && (
                <div className="typing-indicator animate-fade-in">
                  <span className="typing-name">{typingUser} está escribiendo</span>
                  <div className="typing-dots">
                    <span></span><span></span><span></span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSendMessage} className="chat-input-area">
              <div className={`chat-input-wrapper ${!canSendMessage() ? 'disabled' : ''}`}>
                <textarea
                  value={newMessage}
                  onChange={handleTyping}
                  placeholder={canSendMessage() ? "Escribe un mensaje..." : "Espera a que el usuario responda..."}
                  disabled={!canSendMessage() || sending}
                  rows={1}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage(e);
                    }
                  }}
                />
                <div className="char-counter">
                  {newMessage.length} / {MAX_CHARS}
                </div>
              </div>
              <button 
                type="submit" 
                className="send-btn" 
                disabled={!newMessage.trim() || !canSendMessage() || sending}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
              </button>
            </form>
          </>
        ) : (
          <div className="empty-chat animate-fade-in">
            <svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="#27272a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
            <h2>Selecciona una conversación</h2>
            <p>Elige un chat de la izquierda para empezar a hablar.</p>
          </div>
        )}
      </div>
    </div>
  );
}