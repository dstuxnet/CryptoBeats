import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './supabaseClient';
import Cropper from 'react-easy-crop'; 
import UploadBeat from './UploadBeat'; 
import './MyBeats.css';

const CB_MULTIPLIER = 7;

const getCroppedImg = async (imageSrc, pixelCrop) => {
  const image = new Image();
  image.src = imageSrc;
  await new Promise((resolve) => { image.onload = resolve; });
  const canvas = document.createElement('canvas');
  canvas.width = pixelCrop.width;
  canvas.height = pixelCrop.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, pixelCrop.x, pixelCrop.y, pixelCrop.width, pixelCrop.height, 0, 0, pixelCrop.width, pixelCrop.height);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => { blob.name = 'cover.jpg'; resolve(blob); }, 'image/jpeg', 0.9);
  });
};

export default function MyBeats({ session, userPlan, onBack }) {
  const [activeTab, setActiveTab] = useState('published'); 
  const [showUploadModal, setShowUploadModal] = useState(false);
  
  const [myBeats, setMyBeats] = useState([]);
  const [pendingBeats, setPendingBeats] = useState([]);
  const [loadingBeats, setLoadingBeats] = useState(true);

  const [playingId, setPlayingId] = useState(null);
  const audioRef = useRef(null);

  const [openMenuId, setOpenMenuId] = useState(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [promoteModalOpen, setPromoteModalOpen] = useState(false);
  const [selectedBeat, setSelectedBeat] = useState(null);
  
  const [editForm, setEditForm] = useState({ title: '', description: '', price: '', key: '', tags: '', bpm: '', coupon: '', couponDiscount: '', discount: '', discountTime: '1 semana' });
  const [editCoverFile, setEditCoverFile] = useState(null);
  const [editPreviewFile, setEditPreviewFile] = useState(null);
  const [editCoverPreview, setEditCoverPreview] = useState(null);

  const [editCropImage, setEditCropImage] = useState(null);
  const [editCrop, setEditCrop] = useState({ x: 0, y: 0 });
  const [editZoom, setEditZoom] = useState(1);
  const [editCroppedAreaPixels, setEditCroppedAreaPixels] = useState(null);

  const [promoteOptions, setPromoteOptions] = useState({ pushTop: false, notify: false });

  const [modalState, setModalState] = useState({ 
    isOpen: false, type: 'alert', title: '', message: '', isDanger: false, onConfirm: null 
  });

  const showAlert = (message, title = 'Aviso') => {
    setModalState({ isOpen: true, type: 'alert', title, message, isDanger: false, onConfirm: null });
  };

  const showConfirm = (message, onConfirm, title = 'Confirmación', isDanger = false) => {
    setModalState({ isOpen: true, type: 'confirm', title, message, isDanger, onConfirm });
  };

  const planLimits = {
    basico: { maxSize: 100, maxBeats: 2, canCoupon: false, canDiscount: false, maxPromos: 0, maxAnnounces: 0 },
    inicial: { maxSize: 200, maxBeats: 5, canCoupon: true, canDiscount: true, maxPromos: 1, maxAnnounces: 0 },
    premium: { maxSize: 300, maxBeats: 8, canCoupon: true, canDiscount: true, maxPromos: 2, maxAnnounces: 1 },
    ultimate: { maxSize: 600, maxBeats: 9999, canCoupon: true, canDiscount: true, maxPromos: 4, maxAnnounces: 4 }
  };
  
  const currentLimits = planLimits[userPlan] || planLimits['basico'];

  const totalBeats = myBeats.length + pendingBeats.length;
  const canUploadMore = totalBeats < currentLimits.maxBeats;

  const [promosLeft, setPromosLeft] = useState(currentLimits.maxPromos);
  const [announcesLeft, setAnnouncesLeft] = useState(currentLimits.maxAnnounces);
  const [uploading, setUploading] = useState(false);

  const fetchMyBeats = async () => {
    if (!session?.user?.id) {
      setLoadingBeats(false);
      return;
    }

    setLoadingBeats(true);
    try {
      const { data, error } = await supabase
        .from('beats')
        .select('*')
        .eq('producer_id', session.user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (data) {
        setMyBeats(data.filter(b => b.status === 'approved'));
        setPendingBeats(data.filter(b => b.status === 'pending'));
      }
    } catch (error) {
      console.error("Error al cargar beats:", error);
    } finally {
      setLoadingBeats(false);
    }
  };

  useEffect(() => {
    fetchMyBeats();
    return () => { if (audioRef.current) audioRef.current.pause(); };
  }, [session?.user?.id]);

  useEffect(() => {
    setPromosLeft(currentLimits.maxPromos);
    setAnnouncesLeft(currentLimits.maxAnnounces);
  }, [userPlan]);

  useEffect(() => {
    const handleClickOutside = () => setOpenMenuId(null);
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  const handleOpenUploadModal = () => {
    if (!canUploadMore) {
      showAlert(`Has alcanzado el límite de ${currentLimits.maxBeats} beats para tu plan actual.`, 'Límite Alcanzado');
      return;
    }
    setShowUploadModal(true);
  };

  // --- REPRODUCCIÓN SEGURA CON SUPABASE FUNCTIONS ---
  const playAudio = async (id, previewUrl) => {
    if (playingId === id) {
      audioRef.current.pause();
      setPlayingId(null);
      return;
    }
    try {
      const fileKey = previewUrl.split('mixut-previews.s3.filebase.io/')[1];
      if (!fileKey) throw new Error("Formato de URL no válido");

      // Pedir URL firmada a Supabase (Descarga)
      const { data, error } = await supabase.functions.invoke('filebase-manager', {
        body: { action: 'download', bucket: 'mixut-previews', key: fileKey }
      });
      if (error) throw new Error("Error al generar URL segura");

      if (audioRef.current) audioRef.current.pause();
      audioRef.current = new Audio(data.signedUrl);
      audioRef.current.play().catch(error => showAlert("No se pudo reproducir el audio.", "Error de Audio"));
      setPlayingId(id);
      audioRef.current.onended = () => setPlayingId(null);
    } catch (error) {
      console.error(error);
      showAlert("Error de conexión al intentar cargar el audio.", "Error");
    }
  };

  // --- BORRADO SEGURO CON SUPABASE FUNCTIONS ---
  const deleteFileSecurely = async (key) => {
    const { error } = await supabase.functions.invoke('filebase-manager', {
      body: { action: 'delete', bucket: 'mixut-previews', key: key }
    });
    if (error) console.error("Error al borrar archivo de Filebase:", error);
  };

  const processDelete = async (beat) => {
    setUploading(true);
    showAlert('Eliminando archivos y datos. Por favor espera...', 'Eliminando');
    try {
      if (beat.preview_url) {
        const fileKey = beat.preview_url.split('mixut-previews.s3.filebase.io/')[1];
        if (fileKey) await deleteFileSecurely(fileKey);
      }
      if (beat.master_sia_id) {
        await deleteFileSecurely(beat.master_sia_id);
      }
      if (beat.cover_url) {
        const coverFileName = beat.cover_url.split('/').pop();
        if (coverFileName) await supabase.storage.from('covers').remove([coverFileName]);
      }
      const { error: dbError } = await supabase.from('beats').delete().eq('id', beat.id);
      if (dbError) throw new Error(dbError.message);
      fetchMyBeats();
      showAlert('Beat y todos sus archivos eliminados correctamente.', 'Éxito');
    } catch (error) {
      showAlert('Hubo un error al eliminar: ' + error.message, 'Error');
    } finally {
      setUploading(false);
    }
  };

  const handleCancelReview = (beat) => showConfirm('¿Seguro que quieres cancelar la revisión?', () => processDelete(beat), 'Cancelar Revisión', true);
  const handleDelete = (beat) => showConfirm('¿Seguro que quieres eliminar este beat?', () => processDelete(beat), 'Eliminar Beat', true);

  const handleRemoveCoupon = (id) => {
    showConfirm('¿Ocultar/Eliminar el cupón?', async () => {
      await supabase.from('beats').update({ coupon: null, coupon_discount: 0 }).eq('id', id);
      fetchMyBeats();
    }, 'Eliminar Cupón');
  };

  const openEditModal = (beat) => {
    setSelectedBeat(beat);
    let timeLeft = 'para siempre';
    if (beat.discount_expires_at) {
      const diff = new Date(beat.discount_expires_at) - new Date();
      if (diff > 0) timeLeft = 'custom'; 
    }
    setEditForm({ 
      title: beat.title, description: beat.description || '', price: beat.price, 
      key: beat.key, tags: beat.tags || '', bpm: beat.bpm, 
      coupon: beat.coupon || '', couponDiscount: beat.coupon_discount || '', 
      discount: beat.discount || '', discountTime: timeLeft 
    });
    setEditCoverFile(null);
    setEditPreviewFile(null);
    setEditCoverPreview(beat.cover_url);
    setEditModalOpen(true);
    setOpenMenuId(null);
  };

  const onFileChangeCoverEdit = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => setEditCropImage(reader.result);
      reader.readAsDataURL(file);
    }
  };

  const handleEditCropSave = async () => {
    try {
      const croppedBlob = await getCroppedImg(editCropImage, editCroppedAreaPixels);
      const url = URL.createObjectURL(croppedBlob);
      setEditCoverFile(croppedBlob);
      setEditCoverPreview(url);
      setEditCropImage(null);
    } catch (e) {
      showAlert('Error al recortar la imagen', 'Error');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setUploading(true);
    try {
      let newCoverUrl = selectedBeat.cover_url;
      let newPreviewUrl = selectedBeat.preview_url;

      if (editCoverFile) {
        const coverFileName = `${session.user.id}-${Date.now()}.jpg`;
        await supabase.storage.from('covers').upload(coverFileName, editCoverFile);
        const { data } = await supabase.storage.from('covers').getPublicUrl(coverFileName);
        newCoverUrl = data.publicUrl;
      }

      // --- NUEVA LÓGICA DE SUBIDA SEGURA AL EDITAR CON SANEAMIENTO ---
      if (editPreviewFile) {
        // Limpiamos el nombre del archivo para evitar errores SSL
        const safePreviewName = editPreviewFile.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const previewKey = `previews/${Date.now()}-${safePreviewName}`;
        
        // 1. Pedir URL firmada
        const { data: uploadData, error: uploadError } = await supabase.functions.invoke('filebase-manager', {
          body: { action: 'upload', bucket: 'mixut-previews', key: previewKey, contentType: 'audio/mpeg' }
        });
        if (uploadError) throw new Error("Error al generar URL de subida");

        // 2. Subir archivo
        const res = await fetch(uploadData.signedUrl, {
          method: 'PUT',
          body: editPreviewFile,
          headers: { 'Content-Type': 'audio/mpeg' }
        });
        if (!res.ok) throw new Error("Filebase rechazó la subida (Error de red o SSL)");

        newPreviewUrl = `https://mixut-previews.s3.filebase.io/${previewKey}`;
      }

      let expiresAt = null;
      if (editForm.discount && editForm.discountTime !== 'para siempre') {
        const now = new Date();
        if (editForm.discountTime === '1 dia') now.setDate(now.getDate() + 1);
        if (editForm.discountTime === '3 dias') now.setDate(now.getDate() + 3);
        if (editForm.discountTime === '1 semana') now.setDate(now.getDate() + 7);
        if (editForm.discountTime === '2 semanas') now.setDate(now.getDate() + 14);
        if (editForm.discountTime === '1 mes') now.setMonth(now.getMonth() + 1);
        expiresAt = now.toISOString();
      }

      const { error } = await supabase.from('beats').update({
        title: editForm.title, description: editForm.description, price: parseFloat(editForm.price),
        key: editForm.key, tags: editForm.tags, bpm: parseInt(editForm.bpm),
        coupon: editForm.coupon.trim() === '' ? null : editForm.coupon,
        coupon_discount: editForm.couponDiscount ? parseInt(editForm.couponDiscount) : 0,
        discount: editForm.discount ? parseInt(editForm.discount) : null,
        discount_expires_at: expiresAt, cover_url: newCoverUrl, preview_url: newPreviewUrl
      }).eq('id', selectedBeat.id);

      if (error) throw error;
      setEditModalOpen(false);
      fetchMyBeats();
      showAlert('Beat actualizado correctamente', 'Éxito');
    } catch (error) {
      showAlert('Error al editar: ' + error.message, 'Error');
    } finally {
      setUploading(false);
    }
  };

  const openPromoteModal = (beat) => {
    setSelectedBeat(beat);
    setPromoteOptions({ pushTop: false, notify: false });
    setPromoteModalOpen(true);
    setOpenMenuId(null);
  };

  const handleSavePromote = async (e) => {
    e.preventDefault();
    if (promoteOptions.pushTop && promosLeft <= 0) return showAlert('No tienes promociones restantes.', 'Aviso');
    if (promoteOptions.notify && announcesLeft <= 0) return showAlert('No tienes notificaciones restantes.', 'Aviso');

    const { error } = await supabase.from('beats').update({
      is_promoted: promoteOptions.pushTop, is_announced: promoteOptions.notify
    }).eq('id', selectedBeat.id);

    if (!error) {
      if (promoteOptions.pushTop) setPromosLeft(prev => prev - 1);
      if (promoteOptions.notify) setAnnouncesLeft(prev => prev - 1);
      setPromoteModalOpen(false);
      showAlert('Promoción aplicada con éxito', 'Éxito');
    }
  };

  const isDiscountActive = (beat) => {
    if (!beat.discount) return false;
    if (!beat.discount_expires_at) return true;
    return new Date(beat.discount_expires_at) > new Date();
  };

  return (
    <div className="my-beats-page">
      
      {modalState.isOpen && (
        <div className="custom-modal-overlay">
          <div className="custom-modal">
            <h3>{modalState.title}</h3>
            <p>{modalState.message}</p>
            <div className="custom-modal-buttons">
              {modalState.type === 'confirm' && (
                <button className="btn-modal-cancel" onClick={() => setModalState({ ...modalState, isOpen: false })}>Cancelar</button>
              )}
              <button className={modalState.isDanger ? 'btn-modal-danger' : 'btn-modal-confirm'} onClick={() => {
                setModalState({ ...modalState, isOpen: false });
                if (modalState.onConfirm) modalState.onConfirm();
              }}>
                {modalState.type === 'confirm' ? 'Aceptar' : 'Entendido'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="my-beats-header" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '20px' }}>
        <button onClick={onBack} style={{ background: 'transparent', border: 'none', color: '#a1a1aa', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '14px' }}>
          ← Volver al inicio
        </button>
        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
          <h1>Mis Beats</h1>
          <button 
            className="btn-upload-new" 
            onClick={handleOpenUploadModal}
            style={{ opacity: canUploadMore ? 1 : 0.5, cursor: canUploadMore ? 'pointer' : 'not-allowed' }}
          >
            + Subir Nuevo Beat ({totalBeats}/{currentLimits.maxBeats === 9999 ? '∞' : currentLimits.maxBeats})
          </button>
        </div>
      </div>

      <div className="beats-tabs">
        <button className={activeTab === 'published' ? 'active' : ''} onClick={() => setActiveTab('published')}>Publicados ({myBeats.length})</button>
        <button className={activeTab === 'pending' ? 'active' : ''} onClick={() => setActiveTab('pending')}>Pendientes ({pendingBeats.length})</button>
      </div>

      {loadingBeats ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '50px', flexDirection: 'column', alignItems: 'center', gap: '15px' }}>
           <div className="spinner"></div>
           <p style={{ color: '#a1a1aa' }}>Cargando tus beats...</p>
        </div>
      ) : (
        <>
          {activeTab === 'published' && (
            myBeats.length === 0 ? (
              <div className="empty-beats-state animate-fade-in">
                <svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="1.5" style={{ marginBottom: '15px', opacity: 0.8 }}>
                  <path d="M9 18V5l12-2v13"></path>
                  <circle cx="6" cy="18" r="3"></circle>
                  <circle cx="18" cy="16" r="3"></circle>
                </svg>
                <h2 style={{ fontSize: '24px', fontWeight: '800', color: '#fff', margin: '0 0 10px 0' }}>No hay beats publicados</h2>
                <p style={{ color: '#a1a1aa', marginBottom: '25px' }}>Parece que aún no tienes beats aprobados en tu perfil. ¡Sube uno nuevo y empieza a vender!</p>
                <button className="btn-upload-new" onClick={handleOpenUploadModal}>+ Subir mi primer beat</button>
              </div>
            ) : (
              <div className="my-beats-grid">
                {myBeats.map(beat => {
                  const hasActiveDiscount = isDiscountActive(beat);
                  const totalDiscount = (beat.discount || 0) + (beat.coupon ? (beat.coupon_discount || 0) : 0);
                  
                  return (
                    <div className="my-beat-card" key={beat.id}>
                      <img src={beat.cover_url} alt={beat.title} className="my-beat-cover" />
                      <div className="my-beat-info">
                        <h3 title={beat.title}>{beat.title}</h3>
                        <p style={{ fontSize: '14px', fontWeight: 'bold' }}>
                          ${beat.price} USDT <span style={{ color: '#A855F7' }}>(${(beat.price * CB_MULTIPLIER).toLocaleString()} CB)</span>
                        </p>

                        {(hasActiveDiscount || beat.coupon) && (
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '5px' }}>
                            {hasActiveDiscount && (
                              <span className="discount-badge">
                                -{totalDiscount}% OFF {beat.discount_expires_at ? `(Expira: ${new Date(beat.discount_expires_at).toLocaleDateString()})` : ''}
                              </span>
                            )}
                            {beat.coupon && (
                              <div className="coupon-badge">
                                Cupón: {beat.coupon} (-{beat.coupon_discount || 0}%) <button onClick={() => handleRemoveCoupon(beat.id)} title="Ocultar/Eliminar">×</button>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="audio-wrapper">
                          <button className="play-btn-custom" onClick={() => playAudio(beat.id, beat.preview_url)}>
                            {playingId === beat.id ? (
                               <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                            ) : (
                               <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                            )}
                          </button>
                          <span style={{ fontSize: '12px', color: '#a1a1aa' }}>Reproducir Preview</span>
                        </div>
                      </div>
                      
                      <div className="menu-container">
                        <button className="btn-dots" onClick={(e) => { e.stopPropagation(); setOpenMenuId(openMenuId === beat.id ? null : beat.id); }}>⋮</button>
                        {openMenuId === beat.id && (
                          <div className="dropdown-actions">
                            <button onClick={() => openPromoteModal(beat)}>Promocionar</button>
                            <button onClick={() => openEditModal(beat)}>Editar</button>
                            <button className="delete-text" onClick={() => handleDelete(beat)}>Borrar</button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {activeTab === 'pending' && (
            pendingBeats.length === 0 ? (
              <div className="empty-beats-state animate-fade-in">
                <svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="1.5" style={{ marginBottom: '15px', opacity: 0.8 }}>
                  <circle cx="12" cy="12" r="10"></circle>
                  <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
                <h2 style={{ fontSize: '24px', fontWeight: '800', color: '#fff', margin: '0 0 10px 0' }}>No hay beats pendientes</h2>
                <p style={{ color: '#a1a1aa', marginBottom: '25px' }}>No tienes beats esperando revisión. Todo está al día.</p>
              </div>
            ) : (
              <div className="my-beats-grid">
                {pendingBeats.map(beat => (
                  <div className="pending-beat-card" key={beat.id}>
                    <div className="pending-cover-wrapper">
                      <img src={beat.cover_url} alt={beat.title} />
                      <div className="pending-overlay">
                        <div className="pending-status-pill">
                          <span className="pulse-dot"></span>
                          En Revisión
                        </div>
                      </div>
                    </div>

                    <div className="pending-content">
                      <h3 title={beat.title}>{beat.title}</h3>
                      <p>El equipo de CryptoBeats está revisando tu beat. Te avisaremos cuando esté aprobado.</p>
                      <button className="btn-cancel-review" onClick={() => handleCancelReview(beat)}>
                        Cancelar Subida
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </>
      )}

      {editModalOpen && (
        <div className="modal-overlay">
          <div className="upload-modal">
            <button className="close-btn" onClick={() => setEditModalOpen(false)}>×</button>
            <h2>Editar Beat</h2>
            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div style={{ display: 'flex', gap: '20px', alignItems: 'center', marginBottom: '10px' }}>
                <div className="image-preview-container">
                  {editCoverPreview && <img src={editCoverPreview} alt="Cover" />}
                </div>
                <div>
                  <label style={{ cursor: 'pointer', background: '#A855F7', color: 'white', padding: '10px 16px', borderRadius: '8px', fontSize: '14px', fontWeight: 'bold' }}>
                    Cambiar Portada
                    <input type="file" accept="image/*" onChange={onFileChangeCoverEdit} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Título</label>
                  <input type="text" value={editForm.title} onChange={e => setEditForm({...editForm, title: e.target.value})} required maxLength={50} />
                </div>
                <div className="form-group">
                  <label>Precio (USDT)</label>
                  <input type="number" value={editForm.price} onChange={e => setEditForm({...editForm, price: e.target.value})} required min="0.01" />
                </div>
                <div className="form-group">
                  <label>BPM</label>
                  <input type="number" value={editForm.bpm} onChange={e => setEditForm({...editForm, bpm: e.target.value})} required min="1" maxLength={3} />
                </div>
                <div className="form-group">
                  <label>Key</label>
                  <input type="text" value={editForm.key} onChange={e => setEditForm({...editForm, key: e.target.value})} required maxLength={15} />
                </div>
                <div className="form-group full-width">
                  <label>Tags</label>
                  <input type="text" value={editForm.tags} onChange={e => setEditForm({...editForm, tags: e.target.value})} maxLength={100} />
                </div>
                <div className="form-group full-width">
                  <label>Descripción</label>
                  <textarea value={editForm.description} onChange={e => setEditForm({...editForm, description: e.target.value})} maxLength={300}></textarea>
                </div>
                <div className={`form-group ${!currentLimits.canCoupon ? 'locked-feature' : ''}`}>
                  <label>Cupón</label>
                  <input type="text" value={editForm.coupon} onChange={e => setEditForm({...editForm, coupon: e.target.value})} placeholder="Dejar vacío para borrar" disabled={!currentLimits.canCoupon} maxLength={20} />
                </div>
                {editForm.coupon && (
                  <div className={`form-group ${!currentLimits.canCoupon ? 'locked-feature' : ''}`}>
                    <label>Descuento del Cupón (%)</label>
                    <input type="number" value={editForm.couponDiscount} onChange={e => setEditForm({...editForm, couponDiscount: e.target.value})} placeholder="Ej: 10" disabled={!currentLimits.canCoupon} min="1" max="100" maxLength={3} />
                  </div>
                )}
                <div className={`form-group ${!currentLimits.canDiscount ? 'locked-feature' : ''}`}>
                  <label>Descuento General (%)</label>
                  <input type="number" value={editForm.discount} onChange={e => setEditForm({...editForm, discount: e.target.value})} disabled={!currentLimits.canDiscount} min="1" max="100" maxLength={3} />
                </div>
                {editForm.discount && currentLimits.canDiscount && (
                  <div className="form-group full-width">
                    <label>Duración del descuento general</label>
                    <select value={editForm.discountTime} onChange={e => setEditForm({...editForm, discountTime: e.target.value})} style={{ padding: '12px', background: '#121212', border: '1px solid #A855F7', color: 'white', borderRadius: '8px' }}>
                      <option value="1 dia">1 Día</option>
                      <option value="3 dias">3 Días</option>
                      <option value="1 semana">1 Semana</option>
                      <option value="2 semanas">2 Semanas</option>
                      <option value="1 mes">1 Mes</option>
                      <option value="para siempre">Para Siempre</option>
                    </select>
                  </div>
                )}
                <div className="form-group full-width">
                  <label>Cambiar Preview (MP3)</label>
                  <input type="file" accept="audio/mpeg" onChange={e => setEditPreviewFile(e.target.files[0])} style={{ padding: '10px', background: '#121212', border: '1px solid #333', borderRadius: '8px' }} />
                </div>
              </div>
              <button type="submit" className="btn-primary" disabled={uploading} style={{ background: 'linear-gradient(135deg, #A855F7, #7e22ce)', color: 'white', border: 'none', padding: '14px', borderRadius: '10px', fontWeight: 'bold', fontSize: '16px', cursor: 'pointer', marginTop: '20px' }}>{uploading ? 'Guardando...' : 'Guardar Cambios'}</button>
            </form>
          </div>
        </div>
      )}

      {promoteModalOpen && (
        <div className="modal-overlay">
          <div className="auth-container">
            <button className="close-btn" onClick={() => setPromoteModalOpen(false)}>×</button>
            <h2 className="auth-title">Promocionar Beat</h2>
            <p style={{ textAlign: 'center', color: '#a1a1aa', marginBottom: '20px' }}>{selectedBeat?.title}</p>
            <form onSubmit={handleSavePromote} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div className="checkbox-group">
                <input type="checkbox" id="pushTop" checked={promoteOptions.pushTop} onChange={e => setPromoteOptions({...promoteOptions, pushTop: e.target.checked})} disabled={promosLeft === 0} />
                <label htmlFor="pushTop">Aparecer primero en la página (Usos: {promosLeft})</label>
              </div>
              <div className="checkbox-group">
                <input type="checkbox" id="notify" checked={promoteOptions.notify} onChange={e => setPromoteOptions({...promoteOptions, notify: e.target.checked})} disabled={announcesLeft === 0} />
                <label htmlFor="notify">Notificar a todos los usuarios (Usos: {announcesLeft})</label>
              </div>
              <button type="submit" className="btn-primary" style={{ background: 'linear-gradient(135deg, #A855F7, #7e22ce)', color: 'white', border: 'none', padding: '14px', borderRadius: '10px', fontWeight: 'bold', fontSize: '16px', cursor: 'pointer', marginTop: '10px' }}>Aplicar Promoción</button>
            </form>
          </div>
        </div>
      )}

      <UploadBeat 
        isOpen={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        session={session}
        userPlan={userPlan}
        onSuccess={fetchMyBeats}
        showAlert={showAlert}
        showConfirm={showConfirm}
      />

      {editCropImage && (
        <div className="cropper-modal">
          <h2 style={{ marginBottom: '15px', textAlign: 'center' }}>Ajusta tu Portada</h2>
          <div className="cropper-container">
            <Cropper
              image={editCropImage}
              crop={editCrop}
              zoom={editZoom}
              aspect={1}
              onCropChange={setEditCrop}
              onCropComplete={(_, croppedPixels) => setEditCroppedAreaPixels(croppedPixels)}
              onZoomChange={setEditZoom}
            />
          </div>
          <div className="cropper-controls">
            <input type="range" value={editZoom} min={1} max={3} step={0.1} aria-labelledby="Zoom" onChange={(e) => setEditZoom(e.target.value)} />
            <div style={{ display: 'flex', gap: '15px' }}>
              <button onClick={() => setEditCropImage(null)} style={{ padding: '10px 20px', background: '#333', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>Cancelar</button>
              <button onClick={handleEditCropSave} style={{ padding: '10px 20px', background: '#A855F7', color: 'white', fontWeight: 'bold', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>Recortar y Guardar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}