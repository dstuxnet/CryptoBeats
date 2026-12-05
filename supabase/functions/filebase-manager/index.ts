import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from "npm:@aws-sdk/client-s3"
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Manejar la petición preflight de CORS
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Recibir los datos desde tu React
    const { action, bucket, key, contentType } = await req.json()

    // Configurar el cliente de Filebase de forma segura
    const s3 = new S3Client({
      endpoint: 'https://s3.filebase.io',
      region: 'us-east-1',
      credentials: {
        accessKeyId: Deno.env.get('FILEBASE_KEY') || '',
        secretAccessKey: Deno.env.get('FILEBASE_SECRET') || '',
      },
    })

    // ACCIÓN: SUBIR ARCHIVO
    if (action === 'upload') {
      const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType })
      const signedUrl = await getSignedUrl(s3, command, { expiresIn: 900 })
      return new Response(JSON.stringify({ signedUrl }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    // ACCIÓN: DESCARGAR / REPRODUCIR ARCHIVO
    if (action === 'download') {
      const command = new GetObjectCommand({ Bucket: bucket, Key: key })
      const signedUrl = await getSignedUrl(s3, command, { expiresIn: 900 })
      return new Response(JSON.stringify({ signedUrl }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    // ACCIÓN: BORRAR ARCHIVO
    if (action === 'delete') {
      const command = new DeleteObjectCommand({ Bucket: bucket, Key: key })
      await s3.send(command)
      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    return new Response(JSON.stringify({ error: 'Acción no válida' }), { status: 400, headers: corsHeaders })
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: corsHeaders })
  }
})