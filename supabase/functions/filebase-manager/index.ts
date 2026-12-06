import { corsHeaders } from 'npm:@supabase/supabase-js@^2/cors'
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from "npm:@aws-sdk/client-s3"
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner"

Deno.serve(async (req) => {
  // 1. ESTO ES VITAL: El navegador enviará un OPTIONS primero. 
  // Debemos responderle "OK" inmediatamente con los permisos.
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { action, bucket, key, contentType } = await req.json()

    const s3 = new S3Client({
      endpoint: 'https://s3.filebase.io',
      region: 'us-east-1',
      credentials: {
        accessKeyId: Deno.env.get('FILEBASE_KEY') || '',
        secretAccessKey: Deno.env.get('FILEBASE_SECRET') || '',
      },
    })

    let responseData;

    if (action === 'upload') {
      const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType })
      const signedUrl = await getSignedUrl(s3, command, { expiresIn: 900 })
      responseData = { signedUrl }
    } else if (action === 'download') {
      const command = new GetObjectCommand({ Bucket: bucket, Key: key })
      const signedUrl = await getSignedUrl(s3, command, { expiresIn: 900 })
      responseData = { signedUrl }
    } else if (action === 'delete') {
      const command = new DeleteObjectCommand({ Bucket: bucket, Key: key })
      await s3.send(command)
      responseData = { success: true }
    } else {
      return new Response(JSON.stringify({ error: 'Acción no válida' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Devolvemos la respuesta exitosa con los permisos CORS
    return new Response(JSON.stringify(responseData), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

  } catch (error) {
    // Si algo falla, también enviamos los permisos CORS para que el navegador no bloquee el mensaje de error
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})