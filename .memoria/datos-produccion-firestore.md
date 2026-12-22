---
name: datos-produccion-firestore
description: Los postulantes viven en Firestore detras de auth de Google; desde la CLI no se pueden leer (403) — la via es el export CSV del panel
metadata:
  type: project
---

Los postulantes NO estan en el repo (`SEED_POSTULANTES` esta vacio a proposito). Viven en Firestore: proyecto `eoe-aebs`, coleccion `admisiones-db`, doc `v2`, todo el DB serializado como un unico string JSON.

Un GET directo desde la CLI devuelve `403 PERMISSION_DENIED` — las reglas exigen sesion de staff. Para inspeccionar datos reales sin sesion, pedirle al usuario el **export CSV** del panel (boton "⬇ Exportar CSV" en la barra superior). Es mas confiable que pelear con el login en el panel del navegador, que ademas suele no estar visible en la pantalla del usuario.

Para **escribir** postulantes nuevos sin sesion si se puede: la coleccion `postulaciones-inbox` permite create anonimo por diseno (es la puerta del formulario publico). `procesarInbox()` los incorpora con los IDs reales cuando el staff inicia sesion, y no envia mails.

Dato de contexto (ago-2026): 317 de 320 postulantes tienen `fecha` = `2025-01-01`, el placeholder de la importacion masiva del historico. El pipeline todavia no habia recibido postulaciones reales del formulario nuevo.

Ver [[staff-emails-doble-lugar]].
