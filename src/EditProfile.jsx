import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './supabaseClient';
import Cropper from 'react-easy-crop';
import './EditProfile.css';

// --- UTILIDAD PARA RECORTAR LA IMAGEN ---
const createImage = (url) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', (error) => reject(error));
    image.setAttribute('crossOrigin', 'anonymous');
    image.src = url;
  });

async function getCroppedImg(imageSrc, pixelCrop) {
  if (!pixelCrop) throw new Error('No se definió el área de recorte.');
  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el contexto del canvas.');

  const width = Math.max(1, Math.round(pixelCrop.width));
  const height = Math.max(1, Math.round(pixelCrop.height));
  const x = Math.max(0, Math.round(pixelCrop.x));
  const y = Math.max(0, Math.round(pixelCrop.y));

  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(image, x, y, width, height, 0, 0, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error('No se pudo generar el archivo recortado.'));
      resolve(blob);
    }, 'image/jpeg', 0.92);
  });
}

// --- UTILIDAD PARA BORRAR IMÁGENES ANTIGUAS ---
const deleteOldImage = async (url, bucketName) => {
  if (!url) return;
  try {
    const path = url.split(`/${bucketName}/`)[1];
    if (path) await supabase.storage.from(bucketName).remove([path]);
  } catch (err) {
    console.error(`Error borrando imagen antigua del bucket ${bucketName}:`, err);
  }
};

export default function EditProfile({ session, onBack, onGoToProfile }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Estados de los campos
  const [username, setUsername] = useState('');
  const [description, setDescription] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [instagram, setInstagram] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [youtube, setYoutube] = useState('');
  const [spotify, setSpotify] = useState('');
  const [soundcloud, setSoundcloud] = useState('');

  // Estados de Validación
  const [errors, setErrors] = useState({});

  // Estados para Modales
  const [alertMsg, setAlertMsg] = useState({ isOpen: false, title: '', message: '' });
  const [imageOptions, setImageOptions] = useState({ isOpen: false, type: '' });
  const [successModal, setSuccessModal] = useState(false);

  // Estados para el Recorte (Unificados)
  const [imageToCrop, setImageToCrop] = useState(null);
  const [croppingType, setCroppingType] = useState(null); // 'avatar' o 'banner'
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  const bannerInputRef = useRef(null);
  const avatarInputRef = useRef(null);

  const openAlert = (title, message) => setAlertMsg({ isOpen: true, title, message });
  const closeAlert = () => setAlertMsg({ isOpen: false, title: '', message: '' });

  useEffect(() => {
    const fetchProfile = async () => {
      if (!session?.user?.id) return setLoading(false);
      try {
        const { data, error } = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
        if (error && error.code !== 'PGRST116') throw error;

        if (data) {
          setUsername(data.username || session.user.user_metadata?.username || '');
          setDescription(data.description || '');
          setBannerUrl(data.banner_url || '');
          setAvatarUrl(data.avatar_url || session.user.user_metadata?.avatar_url || '');
          setInstagram(data.instagram_url || '');
          setTiktok(data.tiktok_url || '');
          setYoutube(data.youtube_url || '');
          setSpotify(data.spotify_url || '');
          setSoundcloud(data.soundcloud_url || '');
        }
      } catch (error) {
        console.error('Error cargando perfil:', error);
        openAlert('Error', 'No se pudo cargar la información del perfil.');
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [session]);

  // --- VALIDACIÓN DE REDES SOCIALES ---
  const validateSocialUrl = (url, platform) => {
    if (!url.trim()) return true;
    const patterns = {
      instagram: /^(https?:\/\/)?(www\.)?instagram\.com\/[a-zA-Z0-9_.]+\/?$/i,
      tiktok: /^(https?:\/\/)?(www\.)?tiktok\.com\/@[a-zA-Z0-9_.]+\/?$/i,
      youtube: /^(https?:\/\/)?(www\.)?(youtube\.com\/(c\/|channel\/|user\/)?|youtu\.be\/)[a-zA-Z0-9_-]+\/?$/i,
      spotify: /^(https?:\/\/)?(open\.)?spotify\.com\/(artist|user|playlist|album|track)\/[a-zA-Z0-9]+\/?$/i,
      soundcloud: /^(https?:\/\/)?(www\.)?soundcloud\.com\/[a-zA-Z0-9_-]+\/?$/i
    };
    return patterns[platform].test(url.trim());
  };

  const handleInputChange = (setter, field, value) => {
    setter(value);
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: false }));
  };

  // --- LÓGICA DE SELECCIÓN Y RECORTE DE IMÁGENES ---
  const handleFileChange = (e, type) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.addEventListener('load', () => {
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
      setCroppingType(type); // Sabemos si es 'avatar' o 'banner'
      setImageToCrop(reader.result);
    });
    reader.readAsDataURL(file);
    e.target.value = ''; // Resetear input
  };

  const handleSaveCroppedImage = async () => {
    if (!session?.user?.id || !imageToCrop || !croppingType) return;
    
    try {
      setUploading(true);
      const croppedImageBlob = await getCroppedImg(imageToCrop, croppedAreaPixels);
      const file = new File([croppedImageBlob], 'image.jpg', { type: 'image/jpeg' });

      if (croppingType === 'avatar') {
        // Lógica para AVATAR
        if (avatarUrl) await deleteOldImage(avatarUrl, 'avatars');
        
        const filePath = `${session.user.id}/avatar-${Date.now()}.jpg`;
        const { error: uploadError } = await supabase.storage.from('avatars').upload(filePath, file, { upsert: true, contentType: 'image/jpeg' });
        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
        setAvatarUrl(urlData.publicUrl);
        
        await supabase.from('profiles').update({ avatar_url: urlData.publicUrl }).eq('id', session.user.id);
        await supabase.auth.updateUser({ data: { avatar_url: urlData.publicUrl } });

      } else if (croppingType === 'banner') {
        // Lógica para BANNER
        if (bannerUrl) await deleteOldImage(bannerUrl, 'banners');

        const filePath = `${session.user.id}/banner-${Date.now()}.jpg`;
        const { error: uploadError } = await supabase.storage.from('banners').upload(filePath, file, { upsert: true, contentType: 'image/jpeg' });
        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage.from('banners').getPublicUrl(filePath);
        setBannerUrl(urlData.publicUrl);
        
        await supabase.from('profiles').update({ banner_url: urlData.publicUrl }).eq('id', session.user.id);
      }

      setImageToCrop(null);
      setCroppingType(null);
    } catch (err) {
      console.error(err);
      setImageToCrop(null);
      setCroppingType(null);
      openAlert('Error', 'No se pudo subir la imagen.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveImage = async () => {
    try {
      if (imageOptions.type === 'avatar') {
        if (avatarUrl) await deleteOldImage(avatarUrl, 'avatars');
        setAvatarUrl('');
        await supabase.from('profiles').update({ avatar_url: null }).eq('id', session.user.id);
        await supabase.auth.updateUser({ data: { avatar_url: null } });
      } 
      if (imageOptions.type === 'banner') {
        if (bannerUrl) await deleteOldImage(bannerUrl, 'banners');
        setBannerUrl('');
        await supabase.from('profiles').update({ banner_url: null }).eq('id', session.user.id);
      }
    } catch (error) {
      console.error(error);
      openAlert('Error', 'No se pudo eliminar la imagen.');
    } finally {
      setImageOptions({ isOpen: false, type: '' });
    }
  };

  const handleSaveProfile = async () => {
    if (!session?.user?.id) return;

    const newErrors = {
      instagram: !validateSocialUrl(instagram, 'instagram'),
      tiktok: !validateSocialUrl(tiktok, 'tiktok'),
      youtube: !validateSocialUrl(youtube, 'youtube'),
      spotify: !validateSocialUrl(spotify, 'spotify'),
      soundcloud: !validateSocialUrl(soundcloud, 'soundcloud')
    };

    if (Object.values(newErrors).some(isError => isError)) {
      setErrors(newErrors);
      openAlert('Enlace Inválido', 'Uno o más enlaces de redes sociales no coinciden con el formato correcto de la plataforma.');
      return;
    }

    setSaving(true);
    try {
      const updates = {
        id: session.user.id,
        username: username.trim(),
        description: description.trim(),
        instagram_url: instagram.trim(),
        tiktok_url: tiktok.trim(),
        youtube_url: youtube.trim(),
        spotify_url: spotify.trim(),
        soundcloud_url: soundcloud.trim(),
      };

      const { error } = await supabase.from('profiles').upsert(updates);
      if (error) throw error;

      await supabase.auth.updateUser({ data: { username: username.trim() } });
      setSuccessModal(true);
    } catch (error) {
      openAlert('Error', 'Error al guardar los cambios: ' + error.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="edit-profile-loading">Cargando perfil...</div>;
  const avatarInitial = (username || session?.user?.email || '?').charAt(0).toUpperCase();

  return (
    <div className="edit-profile-page">
      
      <button type="button" onClick={onBack} className="floating-back-btn" title="Volver">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="19" y1="12" x2="5" y2="12"></line>
          <polyline points="12 19 5 12 12 5"></polyline>
        </svg>
      </button>

      {successModal && (
        <div className="modal-overlay" onClick={() => setSuccessModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close-x" onClick={() => setSuccessModal(false)}>×</button>
            <div style={{ width: '60px', height: '60px', background: 'rgba(168, 85, 247, 0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
            </div>
            <h3>¡Cambios Guardados!</h3>
            <p>Tu perfil ha sido actualizado correctamente. ¿Deseas ver cómo luce ahora?</p>
            <div className="modal-actions" style={{ marginTop: '20px' }}>
              <button className="modal-btn cancel" onClick={() => setSuccessModal(false)}>Cerrar</button>
              <button className="modal-btn confirm" onClick={() => { setSuccessModal(false); onGoToProfile(); }}>Ver Perfil</button>
            </div>
          </div>
        </div>
      )}

      {alertMsg.isOpen && (
        <div className="modal-overlay" onClick={closeAlert}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close-x" onClick={closeAlert}>×</button>
            <h3>{alertMsg.title}</h3>
            <p>{alertMsg.message}</p>
            <button type="button" className="modal-btn confirm" onClick={closeAlert}>Aceptar</button>
          </div>
        </div>
      )}

      {imageOptions.isOpen && (
        <div className="modal-overlay" onClick={() => setImageOptions({ isOpen: false, type: '' })}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3>Opciones de {imageOptions.type === 'avatar' ? 'Perfil' : 'Banner'}</h3>
            <p>¿Qué deseas hacer?</p>
            <div className="modal-actions">
              {((imageOptions.type === 'avatar' && avatarUrl) || (imageOptions.type === 'banner' && bannerUrl)) && (
                <button type="button" className="modal-btn danger" onClick={handleRemoveImage}>Eliminar</button>
              )}
              <button type="button" className="modal-btn confirm" onClick={() => {
                if (imageOptions.type === 'avatar') avatarInputRef.current?.click();
                else bannerInputRef.current?.click();
                setImageOptions({ isOpen: false, type: '' });
              }}>
                {((imageOptions.type === 'avatar' && avatarUrl) || (imageOptions.type === 'banner' && bannerUrl)) ? 'Cambiar' : 'Subir Imagen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL DE RECORTE (AHORA SIRVE PARA AMBOS) --- */}
      {imageToCrop && (
        <div className="cropper-modal">
          <div className="cropper-header">
            <h3>{croppingType === 'avatar' ? 'Ajusta tu Foto de Perfil' : 'Ajusta tu Banner'}</h3>
            <button type="button" className="cropper-close-btn" onClick={() => setImageToCrop(null)}>×</button>
          </div>
          <div className="cropper-stage">
            <Cropper 
              image={imageToCrop} 
              crop={crop} 
              zoom={zoom} 
              // Si es avatar, recorte cuadrado. Si es banner, rectangular.
              aspect={croppingType === 'avatar' ? 1 : 3 / 1} 
              cropShape={croppingType === 'avatar' ? 'round' : 'rect'} // Hace que el avatar se vea circular al recortar
              onCropChange={setCrop} 
              onCropComplete={(_, croppedPixels) => setCroppedAreaPixels(croppedPixels)} 
              onZoomChange={setZoom} 
            />
          </div>
          <div className="cropper-footer">
            <input type="range" min={1} max={3} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="cropper-zoom-slider" />
            <button type="button" onClick={handleSaveCroppedImage} disabled={uploading || !croppedAreaPixels} className="btn-primary cropper-save-btn">
              {uploading ? 'Subiendo...' : 'Guardar Imagen'}
            </button>
          </div>
        </div>
      )}

      {/* --- CONTENIDO PRINCIPAL --- */}
      <div className="edit-profile-container">
        <div className="profile-card">
          
          <div className="banner-container" onClick={() => setImageOptions({ isOpen: true, type: 'banner' })} style={bannerUrl ? { background: `url("${bannerUrl}") center/cover` } : undefined}>
            <div className="banner-overlay">
              <span className="banner-overlay-badge">Cambiar Banner</span>
            </div>
          </div>
          <input type="file" ref={bannerInputRef} onChange={(e) => handleFileChange(e, 'banner')} accept="image/*" style={{ display: 'none' }} />

          <div className="form-content">
            
            <div className="avatar-row">
              <div className="avatar-container" onClick={() => setImageOptions({ isOpen: true, type: 'avatar' })}>
                <div className="avatar-image-wrapper">
                  {avatarUrl ? <img key={avatarUrl} src={avatarUrl} alt="Avatar" /> : <div className="avatar-initials">{avatarInitial}</div>}
                </div>
              </div>
              <input type="file" ref={avatarInputRef} onChange={(e) => handleFileChange(e, 'avatar')} accept="image/*" style={{ display: 'none' }} />
            </div>

            <div className="form-group full-width">
              <label className="form-label">Nombre de Usuario</label>
              <input type="text" className="form-input" value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>

            <div className="form-group full-width">
              <label className="form-label">Biografía (Descripción)</label>
              <textarea className="form-textarea" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Cuéntale a tus compradores sobre ti..." />
            </div>

            <div className="form-group full-width socials-divider">
              <h3 className="socials-title">Redes Sociales</h3>
            </div>

            <div className="form-group">
              <label className="form-label">Instagram</label>
              <div className={`social-input-wrapper ${errors.instagram ? 'input-error' : ''}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg>
                <input type="text" placeholder="https://instagram.com/tu_usuario" value={instagram} onChange={(e) => handleInputChange(setInstagram, 'instagram', e.target.value)} />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">TikTok</label>
              <div className={`social-input-wrapper ${errors.tiktok ? 'input-error' : ''}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" /></svg>
                <input type="text" placeholder="https://tiktok.com/@tu_usuario" value={tiktok} onChange={(e) => handleInputChange(setTiktok, 'tiktok', e.target.value)} />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">YouTube</label>
              <div className={`social-input-wrapper ${errors.youtube ? 'input-error' : ''}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.42a2.78 2.78 0 0 0-1.94 2C1 8.17 1 12 1 12s0 3.83.42 5.58a2.78 2.78 0 0 0 1.94 2C5.12 20 12 20 12 20s6.88 0 8.6-.42a2.78 2.78 0 0 0 1.94-2C23 15.83 23 12 23 12s0-3.83-.42-5.58z" /><polygon points="9.75 15.02 15.5 12 9.75 8.98 9.75 15.02" /></svg>
                <input type="text" placeholder="https://youtube.com/c/tu_canal" value={youtube} onChange={(e) => handleInputChange(setYoutube, 'youtube', e.target.value)} />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Spotify</label>
              <div className={`social-input-wrapper ${errors.spotify ? 'input-error' : ''}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M8 15.5c2.5-1 6.5-1 9 1" /><path d="M8 12c3-1 8-1 11 1.5" /><path d="M8 8.5c4-1 9-0.5 12 2" /></svg>
                <input type="text" placeholder="https://open.spotify.com/artist/..." value={spotify} onChange={(e) => handleInputChange(setSpotify, 'spotify', e.target.value)} />
              </div>
            </div>

            <div className="form-group full-width">
              <label className="form-label">SoundCloud</label>
              <div className={`social-input-wrapper ${errors.soundcloud ? 'input-error' : ''}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 17V7a3 3 0 0 1 3-3 3 3 0 0 1 3 3v10" /><path d="M5 17v-3a3 3 0 0 1 3-3 3 3 0 0 1 3 3v3" /><path d="M2 17v-2a2 2 0 0 1 2-2 2 2 0 0 1 2 2v2" /></svg>
                <input type="text" placeholder="https://soundcloud.com/tu_usuario" value={soundcloud} onChange={(e) => handleInputChange(setSoundcloud, 'soundcloud', e.target.value)} />
              </div>
            </div>

            <div className="save-actions-row">
              <button type="button" className="btn-secondary" onClick={onGoToProfile}>
                Ver Perfil Público
              </button>
              <button type="button" onClick={handleSaveProfile} disabled={saving} className="btn-primary">
                {saving ? 'Guardando...' : 'Guardar Cambios'}
              </button>
            </div>
            
          </div>
        </div>
      </div>
    </div>
  );
}