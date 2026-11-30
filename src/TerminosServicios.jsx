import React from 'react';

export default function TerminosServicios({ onBack }) {
  return (
    <div style={{ maxWidth: '800px', margin: '40px auto', padding: '20px', color: 'white' }}>
      <button 
        onClick={onBack} 
        style={{ 
          background: 'transparent', border: 'none', color: '#a1a1aa', 
          cursor: 'pointer', display: 'flex', alignItems: 'center', 
          gap: '5px', fontSize: '14px', marginBottom: '20px' 
        }}
      >
        ← Volver
      </button>
      
      <h1 style={{ color: '#A855F7', marginBottom: '20px' }}>Términos y Servicios</h1>
      
      <div style={{ background: '#1a1a1a', padding: '30px', borderRadius: '12px', border: '1px solid #27272a' }}>
        <p style={{ marginBottom: '15px' }}>Bienvenido a <strong>CryptoBeats</strong>. Al acceder y utilizar nuestra plataforma, aceptas cumplir con los siguientes términos y condiciones.</p>
        
        <h3 style={{ color: '#e4e4e7', marginTop: '25px', marginBottom: '10px' }}>1. Uso de la Plataforma</h3>
        <p style={{ color: '#a1a1aa', lineHeight: '1.6' }}>Nuestra plataforma permite la compra y venta de beats musicales utilizando criptomonedas y nuestro token interno (CB). Eres responsable de mantener la confidencialidad de tu cuenta.</p>

        <h3 style={{ color: '#e4e4e7', marginTop: '25px', marginBottom: '10px' }}>2. Licencias y Propiedad Intelectual</h3>
        <p style={{ color: '#a1a1aa', lineHeight: '1.6' }}>Al comprar un beat, adquieres los derechos de licencia especificados por el productor en el momento de la compra. CryptoBeats actúa como intermediario y no reclama la propiedad de los archivos subidos.</p>

        <h3 style={{ color: '#e4e4e7', marginTop: '25px', marginBottom: '10px' }}>3. Pagos y Reembolsos</h3>
        <p style={{ color: '#a1a1aa', lineHeight: '1.6' }}>Todas las transacciones son finales una vez que el archivo ha sido descargado. Debido a la naturaleza digital del producto, no ofrecemos reembolsos, excepto en casos de fallo técnico comprobable.</p>

        <h3 style={{ color: '#e4e4e7', marginTop: '25px', marginBottom: '10px' }}>4. Conducta del Usuario</h3>
        <p style={{ color: '#a1a1aa', lineHeight: '1.6' }}>Queda prohibido subir contenido que infrinja derechos de autor de terceros, contenido de odio, o cualquier material ilegal. Nos reservamos el derecho de eliminar contenido y suspender cuentas.</p>
      </div>
    </div>
  );
}