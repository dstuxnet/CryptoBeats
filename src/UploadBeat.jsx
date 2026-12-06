import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import Cropper from 'react-easy-crop';
import { jsPDF } from 'jspdf'; 
import './UploadBeat.css'; 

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

export default function UploadBeat({ isOpen, onClose, session, userPlan, onSuccess, showAlert, showConfirm }) {
  const [uploadStep, setUploadStep] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState('');

  const [formData, setFormData] = useState({
    title: '', description: '', bpm: '', key: '', tags: '', price: '', 
    coupon: '', couponDiscount: '', discount: '', discountExpiresAt: '', 
    cover: null, previewFile: null, zipFile: null
  });
  
  const [uploadCoverPreview, setUploadCoverPreview] = useState(null);
  const [cropImage, setCropImage] = useState(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  const [licenseData, setLicenseData] = useState({
    exclusivity: 'no-exclusiva',
    formats: { mp3: true, wav: false, stems: false },
    limits: { streams: '', downloads: '' },
    platforms: { youtube: true, social: true, digitalDist: false },
    monetization: { youtubeMonetize: false, proRegister: false },
    requireCredits: true
  });

  const planLimits = {
    basico: { maxSize: 100, canCoupon: false, canDiscount: false },
    inicial: { maxSize: 200, canCoupon: true, canDiscount: true },
    premium: { maxSize: 300, canCoupon: true, canDiscount: true },
    ultimate: { maxSize: 600, canCoupon: true, canDiscount: true }
  };
  const currentLimits = planLimits[userPlan] || planLimits['basico'];

  useEffect(() => {
    if (isOpen) {
      setUploadStep(1);
      setFormData({ title: '', description: '', bpm: '', key: '', tags: '', price: '', coupon: '', couponDiscount: '', discount: '', discountExpiresAt: '', cover: null, previewFile: null, zipFile: null });
      setUploadCoverPreview(null);
      setFileError('');
    }
  }, [isOpen]);

  const handleInputChange = (e) => {
    let { name, value, type, checked } = e.target;
    
    if (name === 'coupon') value = value.slice(0, 5).toUpperCase();
    
    if (['price', 'bpm', 'couponDiscount', 'discount'].includes(name)) {
      if (value.includes('-')) {
        value = value.replace(/-/g, ''); 
      }
      if (['couponDiscount', 'discount'].includes(name) && Number(value) > 100) {
        value = 100;
      }
    }

    setFormData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const onFileChangeCover = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => setCropImage(reader.result);
      reader.readAsDataURL(file);
    }
  };

  const handleCropSave = async () => {
    try {
      const croppedBlob = await getCroppedImg(cropImage, croppedAreaPixels);
      const url = URL.createObjectURL(croppedBlob);
      setFormData(prev => ({ ...prev, cover: croppedBlob }));
      setUploadCoverPreview(url);
      setCropImage(null);
    } catch (e) {
      showAlert('Error al recortar la imagen', 'Error');
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (e.target.name === 'zipFile') {
      const fileSizeMB = file.size / (1024 * 1024);
      if (fileSizeMB > currentLimits.maxSize) {
        setFileError(`El ZIP pesa ${fileSizeMB.toFixed(1)}MB. Tu plan permite máximo ${currentLimits.maxSize}MB.`);
        setFormData(prev => ({ ...prev, zipFile: null }));
        return;
      }
    }
    setFileError('');
    setFormData(prev => ({ ...prev, [e.target.name]: file }));
  };

  const handleNextStep = (e) => {
    e.preventDefault();
    if (!formData.cover) return showAlert('Debes subir y recortar una portada.', 'Faltan datos');
    if (!formData.previewFile) return showAlert('Debes subir un MP3 (Preview).', 'Faltan datos');
    if (!formData.zipFile) return showAlert('Debes subir el ZIP (Máster).', 'Faltan datos');
    
    if (Number(formData.price) <= 0) return showAlert('El precio debe ser mayor a 0.', 'Error');
    if (Number(formData.bpm) <= 0) return showAlert('El BPM debe ser mayor a 0.', 'Error');

    setUploadStep(2);
  };

  const handleFinalSubmit = (e) => {
    e.preventDefault();
    showConfirm('La subida puede tardar unos momentos. NO cierres esta ventana.', executeUpload, 'Iniciar Subida');
  };

  const executeUpload = async () => {
    setUploading(true);
    try {
      const fileSizeMB = formData.zipFile.size / (1024 * 1024);
      const { data: valData, error: valError } = await supabase.functions.invoke('secure-upload', { body: { fileSizeMB } });
      if (valError) throw new Error("Error en validación: " + valError.message);
      if (valData.error) throw new Error(valData.error);

      // 1. Subir Portada (A Supabase Storage)
      const coverFileName = `${session.user.id}-${Date.now()}.jpg`;
      const { error: coverError } = await supabase.storage.from('covers').upload(coverFileName, formData.cover);
      if (coverError) throw new Error("Error subiendo portada: " + coverError.message);
      const { data: publicUrlData } = supabase.storage.from('covers').getPublicUrl(coverFileName);

      // 2. Subir Preview (A Filebase de forma segura y con nombre limpio)
      // Limpiamos el nombre del archivo para evitar errores SSL con espacios o caracteres raros
      const safePreviewName = formData.previewFile.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const previewKey = `previews/${Date.now()}-${safePreviewName}`;
      
      const { data: previewData, error: previewError } = await supabase.functions.invoke('filebase-manager', {
        body: { action: 'upload', bucket: 'mixut-previews', key: previewKey, contentType: 'audio/mpeg' }
      });
      if (previewError) throw new Error("Error al generar URL segura para el Preview");

      const resPreview = await fetch(previewData.signedUrl, {
        method: 'PUT',
        body: formData.previewFile,
        headers: { 'Content-Type': 'audio/mpeg' }
      });
      if (!resPreview.ok) throw new Error("Filebase rechazó la subida del Preview (Error de red o SSL)");
      
      // 3. Subir ZIP (A Filebase de forma segura y con nombre limpio)
      const safeZipName = formData.zipFile.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const masterKey = `masters/${Date.now()}-${safeZipName}`;
      
      const { data: zipData, error: zipError } = await supabase.functions.invoke('filebase-manager', {
        body: { action: 'upload', bucket: 'mixut-previews', key: masterKey, contentType: 'application/zip' }
      });
      if (zipError) throw new Error("Error al generar URL segura para el ZIP");

      const resZip = await fetch(zipData.signedUrl, {
        method: 'PUT',
        body: formData.zipFile,
        headers: { 'Content-Type': 'application/zip' }
      });
      if (!resZip.ok) throw new Error("Filebase rechazó la subida del ZIP (Error de red o SSL)");

      // 4. GENERAR PDF DE LICENCIA
      const doc = new jsPDF();
      doc.setFontSize(22);
      doc.setTextColor(168, 85, 247); 
      doc.text("CRYPTOBEATS - CONTRATO DE LICENCIA", 15, 25);
      
      doc.setFontSize(12);
      doc.setTextColor(0, 0, 0);
      doc.text(`Título del Beat: ${formData.title}`, 15, 40);
      doc.text(`Productor: ${session.user.user_metadata?.username || 'Productor'}`, 15, 50);
      doc.text(`Fecha de emisión: ${new Date().toLocaleDateString()}`, 15, 60);
      
      doc.setFontSize(14);
      doc.text("Términos de la Licencia:", 15, 80);
      doc.setFontSize(11);
      doc.text(`- Modalidad: Licencia ${licenseData.exclusivity.toUpperCase()}`, 20, 90);
      doc.text(`- Formatos incluidos: ${Object.keys(licenseData.formats).filter(k => licenseData.formats[k]).join(', ').toUpperCase()}`, 20, 100);
      doc.text(`- Límite de Streams: ${licenseData.limits.streams || 'Ilimitados'}`, 20, 110);
      doc.text(`- Límite de Descargas: ${licenseData.limits.downloads || 'Ilimitadas'}`, 20, 120);
      
      doc.text("Plataformas permitidas:", 15, 140);
      doc.text(`- ${Object.keys(licenseData.platforms).filter(k => licenseData.platforms[k]).join(', ')}`, 20, 150);
      
      doc.text("Derechos Comerciales:", 15, 170);
      doc.text(`- Monetización en YouTube: ${licenseData.monetization.youtubeMonetize ? 'SÍ' : 'NO'}`, 20, 180);
      doc.text(`- Registro en PROs: ${licenseData.monetization.proRegister ? 'SÍ' : 'NO'}`, 20, 190);
      doc.text(`- Obligatorio dar créditos al productor: ${licenseData.requireCredits ? 'SÍ' : 'NO'}`, 20, 200);

      doc.setFontSize(10);
      doc.setTextColor(100, 100, 100);
      doc.text("Este documento sirve como comprobante legal de la licencia adquirida en CryptoBeats.", 15, 250);

      const pdfBlob = doc.output('blob');
      const pdfFileName = `${session.user.id}-${Date.now()}-license.pdf`;

      // 5. Subir PDF a Supabase
      const { error: pdfError } = await supabase.storage.from('licenses').upload(pdfFileName, pdfBlob, { contentType: 'application/pdf' });
      if (pdfError) throw new Error("Error subiendo PDF: " + pdfError.message);
      const { data: pdfUrlData } = supabase.storage.from('licenses').getPublicUrl(pdfFileName);

      // 6. Guardar en BD
      const { error: dbError } = await supabase.from('beats').insert({
        producer_id: session.user.id, title: formData.title, description: formData.description,
        bpm: parseInt(formData.bpm), key: formData.key, tags: formData.tags,
        price: parseFloat(formData.price), 
        preview_url: `https://mixut-previews.s3.filebase.io/${previewKey}`, 
        cover_url: publicUrlData.publicUrl, 
        master_sia_id: masterKey, // Se guarda la ruta (key) del máster
        status: 'pending', 
        coupon: formData.coupon || null, 
        coupon_discount: formData.couponDiscount ? parseInt(formData.couponDiscount) : 0,
        discount: formData.discount ? parseInt(formData.discount) : null,
        discount_expires_at: formData.discountExpiresAt ? new Date(formData.discountExpiresAt).toISOString() : null,
        license_data: licenseData,
        license_pdf_url: pdfUrlData.publicUrl 
      });

      if (dbError) throw new Error("Error en Base de Datos: " + dbError.message);

      onClose(); 
      onSuccess(); 
      showAlert('¡Beat subido con éxito! El PDF de licencia ha sido generado.', 'Éxito');
      
    } catch (error) {
      console.error("Fallo en la subida:", error);
      showAlert('Hubo un problema: ' + error.message, 'Error Crítico');
    } finally {
      setUploading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="upload-modal-overlay">
      <div className="upload-modal-content">
        
        {uploadStep === 1 ? (
          <>
            <h2 className="upload-title">Paso 1: Detalles del Beat</h2>
            <form onSubmit={handleNextStep} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div className="form-grid">
                
                {/* PORTADA */}
                <div className="form-group full-width">
                  <label>Portada del Beat (Cuadrada) *</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    <div style={{ width: '80px', height: '80px', borderRadius: '10px', overflow: 'hidden', background: '#1a1a1a', border: '1px dashed #444', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {uploadCoverPreview ? <img src={uploadCoverPreview} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{color: '#555', fontSize: '10px', textAlign: 'center'}}>Subir<br/>Imagen</span>}
                    </div>
                    <label className="btn-modal-submit" style={{ padding: '10px 20px', fontSize: '14px', flex: 'none', cursor: 'pointer' }}>
                      Seleccionar Imagen
                      <input type="file" accept="image/*" onChange={onFileChangeCover} style={{ display: 'none' }} />
                    </label>
                  </div>
                </div>

                <div className="form-group">
                  <label>Título *</label>
                  <input type="text" name="title" value={formData.title} onChange={handleInputChange} placeholder="Ej: Midnight Trap" required maxLength={50} />
                </div>
                <div className="form-group">
                  <label>Precio (USDT) *</label>
                  <input type="number" name="price" value={formData.price} onChange={handleInputChange} placeholder="Ej: 25" required min="0.01" step="0.01" />
                  <span style={{ fontSize: '12px', color: '#A855F7', marginTop: '4px' }}>Equivale a {formData.price ? (formData.price * CB_MULTIPLIER).toLocaleString() : 0} CB</span>
                </div>
                <div className="form-group">
                  <label>BPM *</label>
                  <input type="number" name="bpm" value={formData.bpm} onChange={handleInputChange} placeholder="Ej: 140" required min="1" maxLength={3} />
                </div>
                <div className="form-group">
                  <label>Key *</label>
                  <input type="text" name="key" value={formData.key} onChange={handleInputChange} placeholder="Ej: C# Minor" required maxLength={15} />
                </div>
                <div className="form-group full-width">
                  <label>Tags</label>
                  <input type="text" name="tags" value={formData.tags} onChange={handleInputChange} placeholder="Trap, Dark, Hard, 808" maxLength={100} />
                </div>
                <div className="form-group full-width">
                  <label>Descripción</label>
                  <textarea name="description" value={formData.description} onChange={handleInputChange} placeholder="Describe el vibe de tu beat..." maxLength={300} rows="3"></textarea>
                </div>

                <div className={`form-group ${!currentLimits.canCoupon ? 'locked-feature' : ''}`}>
                  <label>
                    Cupón
                    {!currentLimits.canCoupon && <span className="locked-badge">🔒 Requiere Plan Inicial+</span>}
                  </label>
                  <input type="text" name="coupon" value={formData.coupon} onChange={handleInputChange} placeholder="Máx 5 letras (Ej: VIP20)" disabled={!currentLimits.canCoupon} maxLength={5} />
                </div>
                {formData.coupon && currentLimits.canCoupon && (
                  <div className="form-group">
                    <label>Descuento del Cupón (%)</label>
                    <input type="number" name="couponDiscount" value={formData.couponDiscount} onChange={handleInputChange} placeholder="Ej: 10" min="1" max="100" maxLength={3} />
                  </div>
                )}

                <div className={`form-group ${!currentLimits.canDiscount ? 'locked-feature' : ''}`}>
                  <label>
                    Descuento General (%)
                    {!currentLimits.canDiscount && <span className="locked-badge">🔒 Requiere Plan Inicial+</span>}
                  </label>
                  <input type="number" name="discount" value={formData.discount} onChange={handleInputChange} placeholder="Ej: 20" disabled={!currentLimits.canDiscount} min="1" max="100" maxLength={3} />
                </div>
                
                {formData.discount && currentLimits.canDiscount && (
                  <div className="form-group full-width" style={{ animation: 'slideUpFade 0.3s ease-out' }}>
                    <label>Fecha de finalización del descuento general</label>
                    <input 
                      type="date" 
                      name="discountExpiresAt" 
                      value={formData.discountExpiresAt} 
                      onChange={handleInputChange} 
                      min={new Date().toISOString().split('T')[0]}
                      required 
                    />
                  </div>
                )}

                <div className="form-group full-width">
                  <label>Preview del Beat (MP3) *</label>
                  <input type="file" accept="audio/mpeg" name="previewFile" onChange={handleFileChange} required />
                </div>
                <div className="form-group full-width">
                  <label>Archivo ZIP (Máster) * - Máx: {currentLimits.maxSize}MB</label>
                  <input type="file" accept=".zip,.rar,.7z" name="zipFile" onChange={handleFileChange} required />
                  {fileError && <p style={{ color: '#ef4444', fontSize: '12px' }}>{fileError}</p>}
                </div>
              </div>
              
              <div className="modal-actions-row">
                <button type="button" className="btn-modal-cancel" onClick={onClose}>Cancelar</button>
                <button type="submit" className="btn-modal-submit">Continuar a Licencia</button>
              </div>
            </form>
          </>
        ) : (
          <>
            <h2 className="upload-title">Paso 2: Licencia del Beat</h2>
            <form onSubmit={handleFinalSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div className="form-grid">
                <div className="form-group full-width">
                  <label>Modalidad de licencia *</label>
                  <select value={licenseData.exclusivity} onChange={(e) => setLicenseData({...licenseData, exclusivity: e.target.value})}>
                    <option value="no-exclusiva">No Exclusiva</option>
                    <option value="exclusiva">Exclusiva</option>
                  </select>
                </div>
                <div className="form-group full-width">
                  <label>Formatos de entrega incluidos</label>
                  <div style={{ display: 'flex', gap: '15px', marginTop: '5px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#fff', fontSize: '14px' }}>
                      <input type="checkbox" checked={licenseData.formats.mp3} onChange={(e) => setLicenseData({...licenseData, formats: {...licenseData.formats, mp3: e.target.checked}})} /> MP3
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#fff', fontSize: '14px' }}>
                      <input type="checkbox" checked={licenseData.formats.wav} onChange={(e) => setLicenseData({...licenseData, formats: {...licenseData.formats, wav: e.target.checked}})} /> WAV
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#fff', fontSize: '14px' }}>
                      <input type="checkbox" checked={licenseData.formats.stems} onChange={(e) => setLicenseData({...licenseData, formats: {...licenseData.formats, stems: e.target.checked}})} /> Stems
                    </label>
                  </div>
                </div>
                <div className="form-group">
                  <label>Máx. Streams</label>
                  <input type="number" placeholder="Ej: 100000" value={licenseData.limits.streams} onChange={(e) => setLicenseData({...licenseData, limits: {...licenseData.limits, streams: e.target.value}})} min="0" />
                </div>
                <div className="form-group">
                  <label>Máx. Descargas</label>
                  <input type="number" placeholder="Ej: 50000" value={licenseData.limits.downloads} onChange={(e) => setLicenseData({...licenseData, limits: {...licenseData.limits, downloads: e.target.value}})} min="0" />
                </div>
                <div className="form-group full-width">
                  <label>Plataformas permitidas</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '5px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#fff', fontSize: '14px' }}>
                      <input type="checkbox" checked={licenseData.platforms.youtube} onChange={(e) => setLicenseData({...licenseData, platforms: {...licenseData.platforms, youtube: e.target.checked}})} /> YouTube
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#fff', fontSize: '14px' }}>
                      <input type="checkbox" checked={licenseData.platforms.social} onChange={(e) => setLicenseData({...licenseData, platforms: {...licenseData.platforms, social: e.target.checked}})} /> Redes Sociales
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#fff', fontSize: '14px' }}>
                      <input type="checkbox" checked={licenseData.platforms.digitalDist} onChange={(e) => setLicenseData({...licenseData, platforms: {...licenseData.platforms, digitalDist: e.target.checked}})} /> Distribución Digital
                    </label>
                  </div>
                </div>
                <div className="form-group full-width">
                  <label>Derechos de monetización y registro</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '5px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#fff', fontSize: '14px' }}>
                      <input type="checkbox" checked={licenseData.monetization.youtubeMonetize} onChange={(e) => setLicenseData({...licenseData, monetization: {...licenseData.monetization, youtubeMonetize: e.target.checked}})} /> Monetización en YouTube
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#fff', fontSize: '14px' }}>
                      <input type="checkbox" checked={licenseData.monetization.proRegister} onChange={(e) => setLicenseData({...licenseData, monetization: {...licenseData.monetization, proRegister: e.target.checked}})} /> Registro en PROs
                    </label>
                  </div>
                </div>
                <div className="form-group full-width">
                  <label style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#fff', fontSize: '14px' }}>
                    <input type="checkbox" checked={licenseData.requireCredits} onChange={(e) => setLicenseData({...licenseData, requireCredits: e.target.checked})} /> Obligar créditos
                  </label>
                </div>
              </div>

              <div className="modal-actions-row">
                <button type="button" className="btn-modal-cancel" onClick={() => setUploadStep(1)} disabled={uploading}>Volver Atrás</button>
                <button type="submit" className="btn-modal-submit" disabled={uploading}>
                  {uploading ? 'Generando PDF y Subiendo...' : 'Publicar Beat'}
                </button>
              </div>
            </form>
          </>
        )}

        {cropImage && (
          <div className="upload-modal-overlay" style={{ zIndex: 10000 }}>
            <div className="upload-modal-content" style={{ maxWidth: '500px' }}>
              <h2 style={{ marginBottom: '15px', textAlign: 'center', color: '#fff' }}>Ajusta tu Portada</h2>
              <div style={{ position: 'relative', height: '300px', width: '100%', background: '#000', borderRadius: '10px', overflow: 'hidden' }}>
                <Cropper
                  image={cropImage}
                  crop={crop}
                  zoom={zoom}
                  aspect={1}
                  onCropChange={setCrop}
                  onCropComplete={(_, croppedPixels) => setCroppedAreaPixels(croppedPixels)}
                  onZoomChange={setZoom}
                />
              </div>
              <div style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                <input type="range" value={zoom} min={1} max={3} step={0.1} onChange={(e) => setZoom(e.target.value)} style={{ width: '100%', accentColor: '#A855F7' }} />
                <div style={{ display: 'flex', gap: '15px' }}>
                  <button type="button" className="btn-modal-cancel" onClick={() => setCropImage(null)}>Cancelar</button>
                  <button type="button" className="btn-modal-submit" onClick={handleCropSave}>Recortar y Guardar</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}