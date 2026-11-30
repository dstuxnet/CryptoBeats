import React, { useState } from 'react';
import JSZip from 'jszip'; 
import { supabase } from './supabaseClient'; 
import { GetObjectCommand } from '@aws-sdk/client-s3'; 
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'; 
import { filebase } from './filebaseClient'; 
import './Carrito.css';

const CB_MULTIPLIER = 7;

const downloadFilebaseFile = async (fileKey) => {
  if (!fileKey) throw new Error('Archivo no encontrado.');
  const command = new GetObjectCommand({ Bucket: 'mixut-previews', Key: fileKey });
  const signedUrl = await getSignedUrl(filebase, command, { expiresIn: 3600 });
  const response = await fetch(signedUrl);
  if (!response.ok) throw new Error('No se pudo descargar el archivo.');
  return await response.blob();
};

function Carrito({ 
  cart, session, onBack, onExplore, onRemoveFromCart, onClearCart, onPlay, isPlaying, currentBeatId, onGoToDetail
}) {
  const [removeModal, setRemoveModal] = useState({ isOpen: false, beatId: null });
  const [clearModal, setClearModal] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false); 

  // --- ESTADO PARA LAS ALERTAS PERSONALIZADAS ---
  const [customAlert, setCustomAlert] = useState({ 
    isOpen: false, type: 'info', title: '', message: '' 
  });

  const totalUSDT = cart.reduce((sum, beat) => {
    const price = beat.discount > 0 ? beat.price - (beat.price * (beat.discount / 100)) : beat.price;
    return sum + price;
  }, 0);

  const totalCB = Math.round(totalUSDT * CB_MULTIPLIER);

  const handleRemoveClick = (beatId) => setRemoveModal({ isOpen: true, beatId });
  const confirmRemove = () => {
    if (removeModal.beatId) onRemoveFromCart(removeModal.beatId);
    setRemoveModal({ isOpen: false, beatId: null });
  };
  const handleClearClick = () => setClearModal(true);
  const confirmClear = () => { onClearCart(); setClearModal(false); };

  const handleCheckout = async () => {
    if (!session) {
      setCustomAlert({ isOpen: true, type: 'warning', title: 'Inicia Sesión', message: 'Debes iniciar sesión para poder comprar los beats de tu carrito.' });
      return;
    }
    if (cart.length === 0) return;

    setProcessingPayment(true);
    const zip = new JSZip();
    const initializedTxIds = []; 

    try {
      for (const beat of cart) {
        const finalPriceUSDT = beat.discount > 0 ? beat.price - (beat.price * (beat.discount / 100)) : beat.price;
        const finalPriceCB = Math.round(finalPriceUSDT * CB_MULTIPLIER);

        // 1. Iniciar transacción (Retiene dinero)
        const { data: txId, error: initError } = await supabase.rpc('initiate_purchase', {
          buyer: session.user.id, seller: beat.producer_id, beat: beat.id, amount: finalPriceCB
        });
        if (initError) throw new Error(`Error al iniciar compra de ${beat.title}: ${initError.message}`);
        initializedTxIds.push(txId);

        // 2. Descargar de Filebase
        const blob = await downloadFilebaseFile(beat.master_sia_id);
        const safeTitle = beat.title.replace(/[^a-z0-9]/gi, '_');
        zip.file(`${safeTitle}.zip`, blob);

        // 3. Completar transacción (Cobra al comprador y paga al vendedor)
        const { error: completeError } = await supabase.rpc('complete_purchase', { tx_id: txId });
        if (completeError) throw new Error(`Error al completar pago de ${beat.title}: ${completeError.message}`);

        // 4. GUARDAR EN EL HISTORIAL DE COMPRAS (Para que puedan descargarlo luego si cancelan)
        await supabase.from('purchases').insert([{
          user_id: session.user.id,
          beat_id: beat.id,
          transaction_id: txId
        }]);

        // 5. Notificar al vendedor
        await supabase.from('notifications').insert([{
          user_id: beat.producer_id,
          type: 'purchase',
          content: `¡Has vendido el beat "${beat.title}"!`,
          link_id: beat.id,
          is_read: false
        }]);
      }

      // 6. Generar y descargar ZIP
      const content = await zip.generateAsync({ type: "blob" });
      const url = window.URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CryptoBeats_Purchase_${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      onClearCart();
      
      // ALERTA DE ÉXITO PERSONALIZADA
      setCustomAlert({ 
        isOpen: true, 
        type: 'success', 
        title: '¡Compra Exitosa!', 
        message: 'Tu descarga ha comenzado. Si cancelaste la ventana de guardado, no te preocupes, ya está registrado en tu cuenta y podrás descargarlo de nuevo.' 
      });

    } catch (error) {
      console.error("Error en el checkout:", error);
      
      for (const txId of initializedTxIds) {
        await supabase.rpc('cancel_purchase', { tx_id: txId });
      }
      
      // ALERTA DE ERROR PERSONALIZADA
      setCustomAlert({ 
        isOpen: true, 
        type: 'error', 
        title: 'Error en el Pago', 
        message: `Hubo un problema: ${error.message}. Tu saldo ha sido reembolsado automáticamente.` 
      });

    } finally {
      setProcessingPayment(false);
    }
  };

  return (
    <div className="cart-page">
      
      {/* --- MODAL PERSONALIZADO DE ALERTAS --- */}
      {customAlert.isOpen && (
        <div className="modal-overlay animate-fade-in" style={{ zIndex: 9999 }}>
          <div className="modal-content animate-pop-in" style={{ textAlign: 'center', maxWidth: '400px' }}>
            
            <div style={{
              background: customAlert.type === 'success' ? 'rgba(0, 230, 118, 0.1)' : customAlert.type === 'error' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(168, 85, 247, 0.1)',
              color: customAlert.type === 'success' ? '#00e676' : customAlert.type === 'error' ? '#ef4444' : '#A855F7',
              borderRadius: '50%', width: '60px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px auto'
            }}>
              {customAlert.type === 'success' && <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>}
              {customAlert.type === 'error' && <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>}
              {(customAlert.type === 'warning' || customAlert.type === 'info') && <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>}
            </div>

            <h3 style={{ marginTop: 0, fontSize: '20px' }}>{customAlert.title}</h3>
            <p style={{ color: '#a1a1aa', marginBottom: '25px', fontSize: '15px', lineHeight: '1.5' }}>
              {customAlert.message}
            </p>

            <button 
              onClick={() => setCustomAlert({ ...customAlert, isOpen: false })}
              style={{ 
                background: customAlert.type === 'success' ? '#00e676' : customAlert.type === 'error' ? '#ef4444' : '#A855F7', 
                color: customAlert.type === 'success' ? '#000' : '#fff', 
                width: '100%', padding: '14px', borderRadius: '8px', border: 'none', 
                fontWeight: 'bold', cursor: 'pointer', fontSize: '16px', transition: 'opacity 0.2s' 
              }}
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* MODALES DE ADVERTENCIA (Quitar / Vaciar) */}
      {removeModal.isOpen && (
        <div className="modal-overlay animate-fade-in">
          <div className="modal-content animate-pop-in">
            <div className="modal-icon danger-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
            </div>
            <h3>¿Quitar este beat?</h3>
            <p>El beat se eliminará de tu carrito. ¿Estás seguro?</p>
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setRemoveModal({ isOpen: false, beatId: null })}>Cancelar</button>
              <button className="btn-confirm-danger" onClick={confirmRemove}>Sí, quitar</button>
            </div>
          </div>
        </div>
      )}

      {clearModal && (
        <div className="modal-overlay animate-fade-in">
          <div className="modal-content animate-pop-in">
            <div className="modal-icon danger-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
            </div>
            <h3>¿Vaciar todo el carrito?</h3>
            <p>Se eliminarán todos los beats que has seleccionado. Esta acción no se puede deshacer.</p>
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setClearModal(false)}>Cancelar</button>
              <button className="btn-confirm-danger" onClick={confirmClear}>Sí, vaciar</button>
            </div>
          </div>
        </div>
      )}

      {/* HEADER */}
      <div className="cart-header">
        <button className="back-btn" onClick={onBack}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
          Volver
        </button>
        <h1>Tu Carrito de Compras</h1>
      </div>

      {cart.length === 0 ? (
        <div className="empty-cart animate-pop-in">
          <div className="empty-cart-icon-wrapper">
            <svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="#A855F7" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
          </div>
          <h2>Tu carrito está vacío</h2>
          <p>Parece que aún no has añadido ningún beat a tu colección.</p>
          <button className="btn-explore" onClick={onExplore}>Explorar Beats</button>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-items">
            {cart.map((beat, index) => {
              const hasDiscount = beat.discount > 0;
              const finalPrice = hasDiscount ? (beat.price - (beat.price * (beat.discount / 100))).toFixed(2) : beat.price.toFixed(2);
              const finalPriceCB = Math.round(Number(finalPrice) * CB_MULTIPLIER);

              return (
                <div className="cart-item animate-slide-up" key={beat.id} style={{ animationDelay: `${index * 0.08}s` }}>
                  <div className="cart-item-cover" onClick={() => onPlay(beat)}>
                    <img src={beat.cover_url || 'https://via.placeholder.com/100'} alt={beat.title} />
                    <div className={`cart-play-overlay ${currentBeatId === beat.id && isPlaying ? 'playing' : ''}`}>
                      {currentBeatId === beat.id && isPlaying ? (
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="white" className="pulse-anim"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                      ) : (
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg>
                      )}
                    </div>
                  </div>

                  <div className="cart-item-info" onClick={() => onGoToDetail(beat)}>
                    <div className="title-row">
                      <h3>{beat.title}</h3>
                      {hasDiscount && <span className="discount-badge">-{beat.discount}%</span>}
                    </div>
                    <p className="producer-name">{beat.producer_name}</p>
                    <div className="cart-item-tags">
                      {beat.tags && beat.tags.split(',').slice(0, 3).map((tag, i) => (
                        <span key={i}>#{tag.trim()}</span>
                      ))}
                    </div>
                  </div>

                  <div className="cart-item-actions">
                    <div className="cart-item-price">
                      <div className="price-values">
                        <span className="price-usdt">${finalPrice} <small>USDT</small></span>
                        <span className="price-cb">{finalPriceCB} CB</span>
                      </div>
                    </div>
                    <button className="btn-remove" onClick={() => handleRemoveClick(beat.id)} title="Quitar del carrito">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>
                  </div>
                </div>
              );
            })}
            <button className="btn-clear-cart animate-slide-up" style={{ animationDelay: `${cart.length * 0.08}s` }} onClick={handleClearClick}>
              Vaciar carrito
            </button>
          </div>

          <div className="cart-summary animate-slide-up" style={{ animationDelay: '0.2s' }}>
            <h2>Resumen de compra</h2>
            <div className="summary-row">
              <span>Subtotal ({cart.length} {cart.length === 1 ? 'beat' : 'beats'})</span>
              <span>${totalUSDT.toFixed(2)} USDT</span>
            </div>
            <div className="summary-row highlight-row">
              <span>Equivalente en CB</span>
              <span style={{ color: '#A855F7', fontWeight: 'bold' }}>{totalCB} CB</span>
            </div>
            <div className="summary-total">
              <span>Total a pagar</span>
              <span>${totalUSDT.toFixed(2)} <small>USDT</small></span>
            </div>

            <button className="btn-checkout" onClick={handleCheckout} disabled={processingPayment} style={{ opacity: processingPayment ? 0.7 : 1, cursor: processingPayment ? 'not-allowed' : 'pointer' }}>
              {processingPayment ? 'Procesando pago...' : 'Proceder al pago'}
            </button>
            <p className="checkout-note">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{display: 'inline', verticalAlign: 'middle', marginRight: '4px'}}><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
              El pago se realizará de forma segura con tu saldo en CB.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default Carrito;