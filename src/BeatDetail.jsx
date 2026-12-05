import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from './supabaseClient';
// --- IMPORTS PARA FILEBASE ---
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { filebase } from './filebaseClient';
import './BeatDetail.css';

// Multiplicador de USDT a CB (1 USDT = 7 CB)
const CB_MULTIPLIER = 7;

// --- FUNCIÓN PARA DESCARGAR DESDE FILEBASE ---
const downloadFilebaseFile = async (fileKey) => {
  if (!fileKey) {
    throw new Error('Este beat no tiene un archivo asociado.');
  }

  console.log("Intentando descargar desde Filebase la Key:", fileKey);

  let cleanKey = fileKey;
  if (fileKey.includes('http')) {
    if (fileKey.includes('ipfs') || fileKey.includes('w3s.link')) {
      throw new Error('Este archivo está guardado en el formato antiguo de Web3.Storage. Contacta a soporte.');
    }
    cleanKey = fileKey.split('.io/')[1] || fileKey.split('.com/')[1] || fileKey;
  }
  
  const command = new GetObjectCommand({ 
    Bucket: 'mixut-previews',
    Key: cleanKey 
  });
  
  const signedUrl = await getSignedUrl(filebase, command, { expiresIn: 3600 });
  
  const response = await fetch(signedUrl);
  if (!response.ok) {
    throw new Error('No se pudo descargar el archivo. Inténtalo de nuevo.');
  }
  
  const blob = await response.blob();
  return blob;
};

function BeatDetail({ beat: beatProp, onBack, onPlay, isPlaying, currentBeatId, onToggleFavorite, favorites, session, addToCart, onGoToUser }) {
  const { id } = useParams(); 
  const [beat, setBeat] = useState(beatProp || null);
  const [loadingBeat, setLoadingBeat] = useState(!beatProp);

  // --- ESTADOS ---
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [localPlays, setLocalPlays] = useState(beat?.plays || 0);
  const [buying, setBuying] = useState(false);
  const [showAddedMessage, setShowAddedMessage] = useState(false);
  
  // Estados de compra y exclusividad
  const [hasPurchased, setHasPurchased] = useState(false);
  const [salesCount, setSalesCount] = useState(0);
  
  // Modales
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Otro');
  const [showNegotiateModal, setShowNegotiateModal] = useState(false);
  const [negotiatePrice, setNegotiatePrice] = useState('');
  
  // --- ESTADOS PARA COMPARTIR Y AVATAR ---
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [userAvatar, setUserAvatar] = useState(null);

  // Cupones
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(false);
  const [couponMessage, setCouponMessage] = useState({ type: '', text: '' });

  // --- MODAL PERSONALIZADO ---
  const [modal, setModal] = useState({ isOpen: false, type: 'alert', title: '', message: '', onConfirm: null });

  const showAlert = (title, message) => setModal({ isOpen: true, type: 'alert', title, message, onConfirm: null });
  const showConfirm = (title, message, onConfirm) => setModal({ isOpen: true, type: 'confirm', title, message, onConfirm });
  const closeModal = () => setModal({ ...modal, isOpen: false });

  const hasIncremented = useRef(false);

  // Lógica para saber si es exclusivo basado en el JSON de la licencia
  const license = beat?.license_data || {};
  const isExclusive = license.exclusivity === 'exclusiva';

  // Calculamos si es favorito basándonos en el array
  const isFavorite = favorites?.some(f => f.id === beat?.id) || false;

  // 1. EFECTO PARA CARGAR EL BEAT SI SE RECARGA LA PÁGINA (CORREGIDO)
  useEffect(() => {
    const fetchBeatById = async () => {
      // Si ya tenemos el beat por props, quitamos el cargador y salimos
      if (beatProp) {
        setLoadingBeat(false);
        return;
      }

      // Si no hay ID en la URL (ej. se entró a /beat-detail sin ID), quitamos el cargador
      if (!id) {
        setLoadingBeat(false);
        return;
      }

      setLoadingBeat(true);
      
      try {
        const { data, error } = await supabase
          .from('beats')
          .select('*')
          .eq('id', id)
          .single();

        if (error) throw error;

        if (data) {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('username')
            .eq('id', data.producer_id)
            .single();
            
          const beatData = {
            ...data,
            producer_name: profileData?.username || 'Productor Desconocido'
          };
          setBeat(beatData);
          setLocalPlays(beatData.plays || 0);
        } else {
          setBeat(null);
        }
      } catch (err) {
        console.error("Error cargando el beat:", err);
        setBeat(null); // Si hay error, seteamos null para que muestre "Beat no encontrado"
      } finally {
        // EL FINALLY ASEGURA QUE SIEMPRE SE QUITE EL CARGADOR
        setLoadingBeat(false);
      }
    };
    
    fetchBeatById();
  }, [id, beatProp]);

  // 2. EFECTO PARA TRAER LA FOTO DE PERFIL DEL USUARIO LOGUEADO
  useEffect(() => {
    const fetchUserAvatar = async () => {
      if (session?.user?.id) {
        const { data } = await supabase
          .from('profiles')
          .select('avatar_url')
          .eq('id', session.user.id)
          .single();
        if (data && data.avatar_url) {
          setUserAvatar(data.avatar_url);
        }
      }
    };
    fetchUserAvatar();
  }, [session]);

  // 3. EFECTO PRINCIPAL (Reproducciones, ventas, comentarios)
  useEffect(() => {
    if (!beat) return;

    hasIncremented.current = false;
    setLocalPlays(beat.plays || 0);
    setAppliedCoupon(false);
    setCouponMessage({ type: '', text: '' });
    setCouponCode('');
    setShowAddedMessage(false);
    setHasPurchased(false);
    setSalesCount(0);

    const incrementPlays = async () => {
      if (hasIncremented.current) return;
      const { error } = await supabase.rpc('increment_play_count', { beat_id_param: beat.id });
      if (error) {
        console.error("Error al sumar reproducción en Supabase:", error.message);
      } else {
        setLocalPlays(prev => prev + 1);
        hasIncremented.current = true;
      }
    };
    incrementPlays();

    const checkPurchaseAndSales = async () => {
      const { count, error: countError } = await supabase
        .from('transactions')
        .select('*', { count: 'exact', head: true })
        .eq('beat_id', beat.id)
        .eq('status', 'completed');

      if (!countError) setSalesCount(count || 0);

      if (session?.user?.id) {
        const { data, error } = await supabase
          .from('transactions')
          .select('id')
          .eq('beat_id', beat.id)
          .eq('buyer_id', session.user.id)
          .eq('status', 'completed')
          .maybeSingle();

        if (!error && data) setHasPurchased(true);
      }
    };
    checkPurchaseAndSales();

    const fetchComments = async () => {
      const { data, error } = await supabase
        .from('comments')
        .select('*, profiles(username, avatar_url)')
        .eq('beat_id', beat.id)
        .order('created_at', { ascending: false });
      
      if (!error && data) setComments(data);
    };
    fetchComments();
  }, [beat, session]);

  if (loadingBeat) return <div style={{ color: 'white', textAlign: 'center', padding: '100px' }}>Cargando beat...</div>;
  if (!beat) return <div style={{ color: 'white', textAlign: 'center', padding: '100px' }}>Beat no encontrado o no disponible.</div>;

  // --- LÓGICA DE PRECIOS Y DESCUENTOS ---
  const baseDiscount = beat.discount || 0;
  const couponDiscount = appliedCoupon ? (beat.coupon_discount || 0) : 0;
  const totalDiscount = baseDiscount + couponDiscount;
  
  const finalPriceUSDT = totalDiscount > 0 
    ? (beat.price - (beat.price * (totalDiscount / 100))).toFixed(2) 
    : beat.price.toFixed(2);

  const finalPriceCB = Math.round(Number(finalPriceUSDT) * CB_MULTIPLIER);

  const isThisPlaying = currentBeatId === beat.id && isPlaying;
  const publishedDate = beat.created_at 
    ? new Date(beat.created_at).toLocaleDateString('es-ES', { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Desconocido';
  const tagsArray = beat.tags ? beat.tags.split(',').map(tag => tag.trim()) : [];

  // --- LÓGICA DE CUPONES ---
  const handleApplyCoupon = () => {
    const code = couponCode.trim().toUpperCase();
    if (!code || code.length !== 5) {
      setCouponMessage({ type: 'error', text: 'El cupón debe tener exactamente 5 letras.' });
      return;
    }
    
    if (beat.coupon && code === beat.coupon.trim().toUpperCase()) {
      setAppliedCoupon(true);
      setCouponMessage({ type: 'success', text: `¡Cupón aplicado! -${beat.coupon_discount}% extra.` });
    } else {
      setAppliedCoupon(false);
      setCouponMessage({ type: 'error', text: 'Cupón inválido o no existe para este beat.' });
    }
  };

  // --- LÓGICA PARA COPIAR EL ENLACE ---
  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000); // El texto vuelve a la normalidad después de 2 seg
  };

  // --- LÓGICA DE AÑADIR AL CARRITO ---
  const handleAddToCart = () => {
    if (!session) return showAlert('Error', 'Debes iniciar sesión para añadir al carrito.');
    if (beat.producer_id === session.user.id) return showAlert('Error', 'No puedes comprar tu propio beat.');
    if (hasPurchased) return showAlert('Aviso', 'Ya has comprado este beat, puedes encontrarlo en tu panel.');
    if (isExclusive && salesCount > 0) return showAlert('Aviso', 'Este beat exclusivo ya ha sido vendido.');
    
    if (addToCart) {
      addToCart(beat);
      setShowAddedMessage(true);
      setTimeout(() => setShowAddedMessage(false), 3000);
    }
  };

  // --- LÓGICA DE COMPRA CON CB Y DESCARGA DE FILEBASE ---
  const handleBuyNow = () => {
    if (!session) return showAlert('Error', 'Debes iniciar sesión para comprar este beat.');
    if (beat.producer_id === session.user.id) return showAlert('Error', 'No puedes comprar tu propio beat.');
    if (hasPurchased) return showAlert('Aviso', 'Ya has comprado este beat, puedes encontrarlo en tu panel.');
    if (isExclusive && salesCount > 0) return showAlert('Aviso', 'Este beat exclusivo ya ha sido vendido.');

    showConfirm('Confirmar Compra', `¿Comprar "${beat.title}" por ${finalPriceCB} CB? El dinero se retendrá hasta que termine la descarga.`, async () => {
      setBuying(true);
      let txId = null;
      
      const cancelOnUnload = () => {
        if (txId) supabase.rpc('cancel_purchase', { tx_id: txId });
      };
      window.addEventListener('beforeunload', cancelOnUnload);

      try {
        const { data, error: initError } = await supabase.rpc('initiate_purchase', {
          buyer: session.user.id, seller: beat.producer_id, beat: beat.id, amount: finalPriceCB
        });

        if (initError) throw new Error(initError.message);
        txId = data;

        const blob = await downloadFilebaseFile(beat.master_sia_id);

        const { error: completeError } = await supabase.rpc('complete_purchase', { tx_id: txId });
        if (completeError) throw new Error(completeError.message);

        setHasPurchased(true);
        if (!isExclusive) setSalesCount(prev => prev + 1);

        try {
          await supabase.from('notifications').insert([{
            user_id: beat.producer_id,
            type: 'purchase',
            content: `¡Has vendido el beat "${beat.title}"!`,
            link_id: beat.id,
            is_read: false
          }]);
        } catch (notifErr) {
          console.error("Error inesperado en notificación:", notifErr);
        }

        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${beat.title.replace(/[^a-z0-9]/gi, '_')}.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);

        showAlert('¡Compra Exitosa!', '¡Gracias por tu compra! Ya puedes descargar este beat y su licencia en cualquier momento desde tu panel de usuario.');
        
        window.removeEventListener('beforeunload', cancelOnUnload);

      } catch (error) {
        console.error(error);
        if (txId) await supabase.rpc('cancel_purchase', { tx_id: txId });
        showAlert('Error en la compra', 'Hubo un problema con la descarga. Tu saldo ha sido reembolsado automáticamente.');
        window.removeEventListener('beforeunload', cancelOnUnload);
      } finally {
        setBuying(false);
      }
    });
  };

  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    if (!session) return showAlert('Error', 'Debes iniciar sesión para comentar.');
    if (!newComment.trim()) return;

    const { data, error } = await supabase
      .from('comments')
      .insert([{ beat_id: beat.id, user_id: session.user.id, content: newComment }])
      .select('*, profiles(username, avatar_url)');

    if (error) {
      showAlert('Error', 'Error al comentar: ' + error.message);
    } else {
      setComments([data[0], ...comments]);
      setNewComment('');
    }
  };

  const handleReportSubmit = async () => {
    if (!session) return showAlert('Error', 'Debes iniciar sesión para reportar.');
    
    const { error } = await supabase
      .from('reports')
      .insert([{ beat_id: beat.id, reporter_id: session.user.id, reason: reportReason }]);

    if (error) {
      showAlert('Error', 'Error al reportar: ' + error.message);
    } else {
      showAlert('Éxito', 'Reporte enviado al equipo de moderación. Gracias.');
      setShowReportModal(false);
    }
  };

  const handleNegotiateSubmit = () => {
    showAlert('Oferta Enviada', `Oferta de $${negotiatePrice} enviada al productor.`);
    setShowNegotiateModal(false);
  };

  return (
    <div className="beat-detail-page">
      
      <style>{`
        @keyframes fadeInUpMsg {
          from { opacity: 0; transform: translate(-50%, 10px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }
      `}</style>

      {/* MODAL PERSONALIZADO */}
      {modal.isOpen && (
        <div className="bd-modal-overlay" style={{ zIndex: 9999 }}>
          <div className="bd-modal-content" style={{ maxWidth: '400px', textAlign: 'center' }}>
            <div className="bd-modal-header" style={{ justifyContent: 'center' }}>
              <h3>{modal.title}</h3>
            </div>
            <div className="bd-modal-body" style={{ padding: '20px' }}>
              <p style={{ color: '#a1a1aa', fontSize: '15px', lineHeight: '1.5' }}>{modal.message}</p>
            </div>
            <div className="bd-modal-footer" style={{ display: 'flex', gap: '10px', justifyContent: 'center', padding: '20px' }}>
              {modal.type === 'confirm' ? (
                <>
                  <button onClick={closeModal} style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', background: '#333', color: 'white', cursor: 'pointer', fontWeight: 'bold', flex: 1 }}>Cancelar</button>
                  <button onClick={() => { modal.onConfirm(); closeModal(); }} style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', background: '#2563eb', color: 'white', cursor: 'pointer', fontWeight: 'bold', flex: 1 }}>Aceptar</button>
                </>
              ) : (
                <button onClick={closeModal} style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', background: '#2563eb', color: 'white', cursor: 'pointer', fontWeight: 'bold', width: '100%' }}>Entendido</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Botón Volver */}
      <div className="beat-detail-nav">
        <button className="bd-back-btn" onClick={onBack}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
          Volver
        </button>
      </div>

      <div className="beat-detail-layout">
        
        {/* --- COLUMNA IZQUIERDA --- */}
        <aside className="bd-sidebar">
          <div className="bd-cover-wrapper">
            <img src={beat.cover_url || 'https://via.placeholder.com/400'} alt={beat.title} className="bd-cover" />
            <button className="bd-play-overlay" onClick={() => onPlay(beat)}>
              {isThisPlaying ? (
                <svg width="40" height="40" viewBox="0 0 24 24" fill="white"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
              ) : (
                <svg width="40" height="40" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg>
              )}
            </button>
          </div>

          <div className="bd-main-info">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
              <h1 className="bd-title" style={{ margin: 0, lineHeight: '1.2' }}>{beat.title}</h1>
              
              {/* BOTONES DE ACCIÓN (Favorito y Compartir) */}
              <div style={{ display: 'flex', gap: '10px' }}>
                <button 
                  className={`bd-action-btn ${isFavorite ? 'active' : ''}`} 
                  onClick={() => onToggleFavorite(beat.id)} 
                  title="Favorito"
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '5px' }}
                >
                  <svg width="26" height="26" viewBox="0 0 24 24" fill={isFavorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                </button>
                
                <button 
                  onClick={() => setShowShareModal(true)} 
                  title="Compartir"
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '5px', color: '#a1a1aa', transition: 'color 0.2s' }}
                  onMouseEnter={(e) => e.currentTarget.style.color = '#fff'}
                  onMouseLeave={(e) => e.currentTarget.style.color = '#a1a1aa'}
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>
                </button>
              </div>
            </div>
            
            {/* NOMBRE DEL PRODUCTOR CLIQUEABLE */}
            <div className="bd-producer-row" style={{ marginTop: '5px' }}>
              <span 
                className="bd-producer" 
                onClick={() => onGoToUser(beat.producer_id)}
                style={{ cursor: 'pointer' }}
                title="Ver perfil del productor"
              >
                {beat.producer_name}
              </span>
            </div>
          </div>

          <div className="bd-info-box" style={{ marginTop: '15px' }}>
            <h4>Información</h4>
            <div className="bd-info-grid">
              <span className="info-label">Publicado</span>
              <span className="info-value">{publishedDate}</span>
              
              <span className="info-label">BPM</span>
              <span className="info-value">{beat.bpm || '--'}</span>
              
              <span className="info-label">Tonalidad</span>
              <span className="info-value">{beat.key || '--'}</span>
              
              <span className="info-label">Reproducciones</span>
              <span className="info-value">{localPlays.toLocaleString()}</span> 

              {!isExclusive && (
                <>
                  <span className="info-label">Ventas</span>
                  <span className="info-value">{salesCount}</span>
                </>
              )}
            </div>
          </div>

          {tagsArray.length > 0 && (
            <div className="bd-tags-section">
              <h4>Etiquetas</h4>
              <div className="bd-tags-list">
                {tagsArray.map((tag, idx) => (
                  <span key={idx} className="bd-tag">#{tag}</span>
                ))}
              </div>
            </div>
          )}

          <button className="bd-report-btn" onClick={() => session ? setShowReportModal(true) : showAlert('Error', 'Inicia sesión para reportar')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path><line x1="4" y1="22" x2="4" y2="15"></line></svg>
            Reportar Beat
          </button>
        </aside>

        {/* --- COLUMNA DERECHA --- */}
        <main className="bd-main-content">
          
          <div className="bd-top-bar">
            <div className="bd-price-box">
              <span className="bd-price-label">Total :</span>
              <span className="bd-price-value">
                ${finalPriceUSDT} <span style={{ fontSize: '18px', color: '#A855F7', fontWeight: 'normal' }}>({finalPriceCB} CB)</span>
              </span>
              {totalDiscount > 0 && (
                <span className="bd-discount-badge">-{totalDiscount}% OFF</span>
              )}
            </div>
            
            <div className="bd-top-actions">
              {hasPurchased ? (
                <div style={{ 
                  background: 'rgba(37, 99, 235, 0.15)', color: '#60a5fa', padding: '10px 20px', borderRadius: '8px', fontWeight: 'bold', border: '1px solid #2563eb', display: 'flex', alignItems: 'center', gap: '8px'
                }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                  Ya has comprado este beat (Ve a tu panel)
                </div>
              ) : (isExclusive && salesCount > 0) ? (
                <div style={{ 
                  background: '#27272a', color: '#a1a1aa', padding: '10px 20px', borderRadius: '8px', fontWeight: 'bold', border: '1px solid #3f3f46'
                }}>
                  Vendido (Exclusivo)
                </div>
              ) : (
                <>
                  {beat.allow_negotiation && (
                    <button className="bd-negotiate-btn" onClick={() => setShowNegotiateModal(true)}>
                      Negociar
                    </button>
                  )}
                  
                  <div style={{ position: 'relative' }}>
                    <button 
                      className="bd-add-to-cart" 
                      onClick={handleAddToCart}
                    >
                      {showAddedMessage ? '¡Añadido!' : 'Añadir al carrito'}
                    </button>

                    {showAddedMessage && (
                      <div style={{
                        position: 'absolute', top: '-45px', left: '50%', transform: 'translateX(-50%)', background: '#A855F7', color: 'white', padding: '8px 12px', borderRadius: '6px', fontSize: '13px', fontWeight: 'bold', animation: 'fadeInUpMsg 0.3s ease-out', boxShadow: '0 4px 12px rgba(168, 85, 247, 0.4)', whiteSpace: 'nowrap', zIndex: 10
                      }}>
                        ✓ Añadido al carrito
                      </div>
                    )}
                  </div>

                  <button 
                    className="bd-buy-now" 
                    onClick={handleBuyNow}
                    disabled={buying}
                    style={{ opacity: buying ? 0.7 : 1 }}
                  >
                    {buying ? 'Procesando...' : 'Comprar ahora'}
                  </button>
                </>
              )}
            </div>
          </div>

          {!hasPurchased && !(isExclusive && salesCount > 0) && (
            <div className="bd-coupon-row">
              <div style={{ flex: 1 }}>
                <input 
                  type="text" 
                  placeholder="Cupón (5 letras)" 
                  maxLength={5} 
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  className="bd-coupon-input"
                  style={{ width: '100%' }}
                  disabled={appliedCoupon}
                />
                {couponMessage.text && (
                  <p style={{ color: couponMessage.type === 'success' ? '#00e676' : '#ef4444', fontSize: '12px', marginTop: '5px', fontWeight: 'bold' }}>
                    {couponMessage.text}
                  </p>
                )}
              </div>
              <button 
                className="bd-coupon-btn" 
                onClick={handleApplyCoupon}
                disabled={appliedCoupon || !couponCode.trim()}
              >
                {appliedCoupon ? 'Aplicado' : 'Aplicar'}
              </button>
            </div>
          )}

          {beat.description && (
            <div className="bd-section">
              <h2 className="bd-section-title">Descripción</h2>
              <div className="bd-description" style={{ padding: 0 }}>
                <p>{beat.description}</p>
              </div>
            </div>
          )}

          <div className="bd-section">
            <h2 className="bd-section-title">Comentarios ({comments.length})</h2>
            
            <form className="bd-comment-input-row" onSubmit={handleCommentSubmit}>
              
              {/* AVATAR DEL USUARIO LOGUEADO ACTUALIZADO */}
              <div className="bd-avatar-placeholder" style={{ overflow: 'hidden' }}>
                {userAvatar ? (
                  <img 
                    src={userAvatar} 
                    alt="Tu avatar" 
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                  />
                ) : (
                  session && session.user.email ? session.user.email[0].toUpperCase() : ''
                )}
              </div>

              <input 
                type="text" 
                placeholder={session ? "Comparte tus pensamientos..." : "Inicia sesión para comentar"} 
                className="bd-comment-input" 
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                disabled={!session}
              />
              <button type="submit" className="bd-comment-submit" disabled={!session || !newComment.trim()}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
              </button>
            </form>

            <div className="bd-comments-list">
              {comments.length === 0 ? (
                <p style={{color: '#a1a1aa', fontSize: '14px'}}>Aún no hay comentarios. ¡Sé el primero!</p>
              ) : (
                comments.map((comment) => (
                  <div className="bd-comment" key={comment.id}>
                    <img 
                      src={comment.profiles?.avatar_url || `https://ui-avatars.com/api/?name=${comment.profiles?.username || 'U'}&background=random`} 
                      alt="avatar" 
                      className="bd-comment-avatar" 
                      style={{ objectFit: 'cover' }}
                    />
                    <div className="bd-comment-content">
                      <div className="bd-comment-header">
                        <span className="bd-comment-author">{comment.profiles?.username || 'Usuario'}</span>
                        <span className="bd-comment-date">
                          {new Date(comment.created_at).toLocaleDateString('es-ES')}
                        </span>
                      </div>
                      <p className="bd-comment-text">{comment.content}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </main>
      </div>

      {/* MODAL PARA COMPARTIR EL BEAT */}
      {showShareModal && (
        <div className="bd-modal-overlay" style={{ zIndex: 9999 }}>
          <div className="bd-modal-content" style={{ maxWidth: '450px' }}>
            <div className="bd-modal-header">
              <h3>Compartir Beat</h3>
              <button onClick={() => { setShowShareModal(false); setCopied(false); }} className="bd-modal-close">×</button>
            </div>
            <div className="bd-modal-body" style={{ padding: '20px' }}>
              <p style={{ color: '#a1a1aa', marginBottom: '15px', fontSize: '14px' }}>
                Copia el enlace para compartir este beat con quien quieras.
              </p>
              <div style={{ display: 'flex', gap: '10px' }}>
                <input 
                  type="text" 
                  readOnly 
                  value={window.location.href} 
                  className="bd-coupon-input" 
                  style={{ flex: 1, padding: '12px', borderRadius: '8px', border: '1px solid #333', background: '#121212', color: '#fff', fontSize: '14px' }} 
                />
                <button 
                  onClick={handleCopyLink}
                  style={{ 
                    background: copied ? '#00e676' : '#2563eb', 
                    color: 'white', 
                    border: 'none', 
                    padding: '0 20px', 
                    borderRadius: '8px', 
                    fontWeight: 'bold', 
                    cursor: 'pointer',
                    transition: 'background 0.3s'
                  }}
                >
                  {copied ? '✓ Copiado' : 'Copiar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE REPORTAR BEAT */}
      {showReportModal && (
        <div className="bd-modal-overlay">
          <div className="bd-modal-content">
            <div className="bd-modal-header">
              <h3>Reportar Beat</h3>
              <button onClick={() => setShowReportModal(false)} className="bd-modal-close">×</button>
            </div>
            <div className="bd-modal-body">
              {[
                "Acoso y ciberacoso",
                "Contenido violento o repulsivo",
                "Discurso de odio o violencia",
                "Infracción de derechos de autor",
                "Contenido comercial no deseado o spam",
                "Otro"
              ].map((reason) => (
                <label key={reason} className="bd-radio-label">
                  <span>{reason}</span>
                  <input 
                    type="radio" 
                    name="reportReason" 
                    value={reason} 
                    checked={reportReason === reason}
                    onChange={(e) => setReportReason(e.target.value)}
                  />
                  <span className="bd-radio-checkmark"></span>
                </label>
              ))}
            </div>
            <div className="bd-modal-footer">
              <button className="bd-modal-submit" onClick={handleReportSubmit}>Continuar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE NEGOCIAR PRECIO */}
      {showNegotiateModal && (
        <div className="bd-modal-overlay">
          <div className="bd-modal-content" style={{ maxWidth: '400px' }}>
            <div className="bd-modal-header">
              <h3>Negociar Precio</h3>
              <button onClick={() => setShowNegotiateModal(false)} className="bd-modal-close">×</button>
            </div>
            <div className="bd-modal-body" style={{ padding: '20px' }}>
              <p style={{ color: '#a1a1aa', marginBottom: '15px', fontSize: '14px' }}>
                El precio original es <strong>${beat.price}</strong>. Ingresa el precio que deseas ofrecer.
              </p>
              <input 
                type="number" 
                placeholder="Ej. 25.00" 
                value={negotiatePrice}
                onChange={(e) => setNegotiatePrice(e.target.value)}
                className="bd-coupon-input"
                style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #333', background: '#121212', color: '#fff' }}
              />
            </div>
            <div className="bd-modal-footer">
              <button className="bd-modal-submit" onClick={handleNegotiateSubmit}>Enviar Oferta</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default BeatDetail;