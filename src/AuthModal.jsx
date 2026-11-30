import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from './supabaseClient';

export default function AuthModal({ isOpen, onClose, defaultRegister = false }) {
  const [isRegistering, setIsRegistering] = useState(defaultRegister);
  const [showVerificationModal, setShowVerificationModal] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [username, setUsername] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Sincronizar el estado interno con la prop defaultRegister
  useEffect(() => {
    if (isOpen) {
      setIsRegistering(defaultRegister);
      setErrorMsg('');
    }
  }, [defaultRegister, isOpen]);

  // Lógica de validación de contraseña
  const hasMinLength = password.length >= 8;
  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const isPasswordValid = hasMinLength && hasUpperCase && hasLowerCase && hasNumber;
  const strengthScore = [hasMinLength, hasUpperCase, hasLowerCase, hasNumber].filter(Boolean).length;

  const getStrengthColor = () => {
    if (strengthScore === 0) return '#333';
    if (strengthScore === 1) return '#ef4444';
    if (strengthScore === 2) return '#f97316';
    if (strengthScore === 3) return '#eab308';
    return '#00e676';
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (isRegistering) {
      if (!isPasswordValid) return setErrorMsg('La contraseña no es segura.');
      if (password !== confirmPassword) return setErrorMsg('Las contraseñas no coinciden.');
      if (username.trim() === '') return setErrorMsg('El nombre es obligatorio.');
    }

    setLoading(true);
    try {
      if (isRegistering) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { username } },
        });
        if (error) throw error;
        onClose();
        setShowVerificationModal(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onClose();
      }
    } catch (error) {
      setErrorMsg(error.message);
    } finally {
      setLoading(false);
    }
  };

  // Inicio de sesión y registro con Google o GitHub vía Supabase OAuth
  const handleOAuth = async (provider) => {
    setErrorMsg('');
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider, // 'google' o 'github'
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) throw error;
    } catch (error) {
      setErrorMsg(error.message || `Error al continuar con ${provider}.`);
      setLoading(false);
    }
  };

  if (!isOpen && !showVerificationModal) return null;

  return (
    <>
      {/* MODAL DE LOGIN/REGISTRO */}
      {isOpen && (
        <div className="modal-overlay">
          <div className="auth-container">
            <button className="close-btn" onClick={onClose}>×</button>

            <h2 className="auth-title">{isRegistering ? 'Registrarse' : 'Iniciar Sesión'}</h2>

            {errorMsg && (
              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  color: '#ef4444',
                  padding: '10px',
                  borderRadius: '8px',
                  marginBottom: '15px',
                  fontSize: '13px',
                  textAlign: 'center',
                }}
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAuth}>
              {isRegistering && (
                <div className="input-group">
                  <input
                    type="text"
                    placeholder="Nombre de artista"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </div>
              )}
              <div className="input-group">
                <input
                  type="email"
                  placeholder="Correo electrónico"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="input-group password-wrapper">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Contraseña"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="toggle-password"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                      <line x1="1" y1="1" x2="23" y2="23"></line>
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                      <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                  )}
                </button>
              </div>

              {isRegistering && (
                <>
                  <div className="input-group password-wrapper">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      placeholder="Confirmar Contraseña"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="toggle-password"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    >
                      {showConfirmPassword ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                          <line x1="1" y1="1" x2="23" y2="23"></line>
                        </svg>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                          <circle cx="12" cy="12" r="3"></circle>
                        </svg>
                      )}
                    </button>
                  </div>

                  <div className="password-strength-container">
                    <div className="strength-bar-wrapper">
                      <div
                        className="strength-bar"
                        style={{
                          width: `${(strengthScore / 4) * 100}%`,
                          backgroundColor: getStrengthColor(),
                        }}
                      ></div>
                    </div>
                    <div className="password-req-list">
                      <div className={`req ${hasMinLength ? 'valid' : 'invalid'}`}>• 8+ chars</div>
                      <div className={`req ${hasUpperCase ? 'valid' : 'invalid'}`}>• Mayús</div>
                      <div className={`req ${hasLowerCase ? 'valid' : 'invalid'}`}>• Minús</div>
                      <div className={`req ${hasNumber ? 'valid' : 'invalid'}`}>• Número</div>
                    </div>
                  </div>
                </>
              )}

              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? 'Cargando...' : isRegistering ? 'Crear cuenta' : 'Entrar'}
              </button>
            </form>

            <div className="divider">O continúa con</div>

            <div className="oauth-buttons">
              <button
                onClick={() => handleOAuth('google')}
                className="btn-oauth"
                type="button"
                disabled={loading}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
                Google
              </button>

              <button
                onClick={() => handleOAuth('github')}
                className="btn-oauth"
                type="button"
                disabled={loading}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.11.82-.26.82-.58v-2.03c-3.34.72-4.04-1.61-4.04-1.61-.54-1.38-1.33-1.75-1.33-1.75-1.09-.75.08-.73.08-.73 1.2.08 1.83 1.23 1.83 1.23 1.07 1.83 2.8 1.3 3.49 1 .11-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 013.01-.4c1.02.01 2.05.14 3.01.4 2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.25 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.63-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58C20.57 21.79 24 17.3 24 12c0-6.63-5.37-12-12-12z" />
                </svg>
                GitHub
              </button>
            </div>

            <p className="toggle-text">
              {isRegistering ? '¿Ya tienes cuenta?' : '¿No tienes cuenta?'}{' '}
              <span
                onClick={() => {
                  setIsRegistering(!isRegistering);
                  setErrorMsg('');
                }}
              >
                {isRegistering ? 'Inicia sesión' : 'Regístrate'}
              </span>
            </p>

            {/* --- TEXTO DE TÉRMINOS Y SERVICIOS --- */}
            <p style={{ fontSize: '11px', color: '#71717a', textAlign: 'center', marginTop: '15px' }}>
              Al continuar aceptas los{' '}
              <Link
                to="/terminos-servicios"
                onClick={onClose}
                style={{ color: '#A855F7', textDecoration: 'underline' }}
              >
                términos y servicios
              </Link>
              .
            </p>
          </div>
        </div>
      )}

      {/* MODAL DE VERIFICACIÓN */}
      {showVerificationModal && (
        <div className="modal-overlay">
          <div className="auth-container verification-box" style={{ textAlign: 'center' }}>
            <div
              className="verification-icon"
              style={{ margin: '0 auto 20px', display: 'flex', justifyContent: 'center' }}
            >
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#00e676" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
                <polyline points="22,6 12,13 2,6"></polyline>
              </svg>
            </div>
            <h2 className="auth-title">Verifica tu correo</h2>
            <p style={{ color: '#a1a1aa', marginBottom: '20px' }}>
              Hemos enviado un enlace de verificación a <strong>{email}</strong>. Por favor, revisa tu bandeja de entrada (y la carpeta de spam) para activar tu cuenta.
            </p>
            <p style={{ fontSize: '12px', marginTop: '-10px', color: '#71717a', marginBottom: '20px' }}>
              Deberás verificar tu correo antes de poder iniciar sesión.
            </p>
            <button className="btn-primary" onClick={() => setShowVerificationModal(false)}>
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
}