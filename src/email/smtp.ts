import nodemailer from "nodemailer";

/**
 * Envío de emails por SMTP de Gmail.
 *
 * RNF-03 (c): el agente SOLO se envía emails a sí mismo. Por diseño, esta API
 * no acepta destinatario: siempre usa GMAIL_USER como remitente y destinatario.
 */
export interface MensajeAMiMismo {
  asunto: string;
  html: string;
  texto: string;
}

/** Lo mínimo que necesitamos de un transporte de nodemailer (permite tests sin red). */
export interface Transporte {
  sendMail(opciones: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<{ messageId?: string }>;
}

export function crearTransporteGmail(usuario: string, contrasenaApp: string): Transporte {
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: usuario, pass: contrasenaApp },
  });
}

export function crearEnviador(usuario: string, transporte: Transporte) {
  return {
    async enviarAMiMismo(m: MensajeAMiMismo): Promise<string | undefined> {
      const info = await transporte.sendMail({
        from: `Agente Ofertas <${usuario}>`,
        to: usuario,
        subject: m.asunto,
        html: m.html,
        text: m.texto,
      });
      return info.messageId;
    },
  };
}
