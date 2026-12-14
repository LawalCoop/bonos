# Pagos: Mercado Pago + BPN Pagos

## Idea central

Toda venta pasa por dos registros nuestros:

- **Orden**: la intención de cobro. Se guarda *antes* de mandar a nadie a pagar.
- **Pago**: la plata que efectivamente entró (online, efectivo, transferencia u otro).

Los bonos se emiten recién cuando la pasarela confirma, consultándole a ella.
Ni el aviso (webhook) ni la URL de vuelta se toman como prueba de pago.

## Aristas

| Tema | Decisión |
|---|---|
| Aviso repetido, o aviso y consulta a la vez | La orden se acredita una sola vez, en una transacción |
| Aviso perdido | Se verifica al volver a la web, desde la venta en puerta y con un botón en Admin → Pagos |
| Aviso falso (BPN no firma) | Solo dispara una consulta a la API de BPN |
| Dos pagos sobre una misma orden | El segundo se registra como `DUPLICADO` para devolverlo |
| Se cobra menos de lo pedido | Orden en `REVISION`, sin bonos |
| Pago que llega después del vencimiento | Se acredita igual: la plata entró |
| Sobreventa | La venta web controla capacidad; las órdenes sin vencer reservan lugar |
| Venta en puerta con sala llena | No se bloquea: decide quien está en la puerta |
| Devoluciones | BPN no las documenta. La plata se devuelve desde el panel de la pasarela y acá se marca: cancela bonos, descuenta recaudado y puntos |
| Comisiones | Mercado Pago informa la real. BPN no: se estima con un porcentaje configurable |
| Bordereau | No cambia. No descuenta comisiones de las pasarelas en bonos web |
| Cambio de precio posterior | La orden y el bono guardan el precio del momento |
| Datos anteriores | Los pagos viejos quedan como Mercado Pago. Las ventas viejas en efectivo no tienen registro de pago |
| Ventas externas | Siguen aparte; no son cobros nuestros |
| Claves | Variables de entorno (Mercado Pago también acepta las cargadas en Configuración) |

## Medios de pago

Admin → Configuración → Pagos: un interruptor por pasarela. Con las dos activas,
elige quien compra. Una pasarela sin credenciales no se ofrece.

## Admin → Pagos

Totales (cobrado, comisiones, neto, devuelto, entradas, ticket promedio), cortes
por medio, evento y día, listado con filtros, órdenes sin completar y CSV.

## Variables de entorno

```
BPN_CLIENT_ID=
BPN_CLIENT_SECRET=
BPN_ENTORNO=pruebas        # o "produccion"
```

## Puesta en producción

1. Aplicar la migración (`npx prisma migrate deploy`) **antes** de publicar el
   código. Solo agrega cosas, así que el código actual sigue funcionando.
2. Publicar.
3. Cargar las variables de BPN y probar en `pruebas`.
4. Pasar a `produccion`, hacer una compra real chica y devolverla.
5. BPN nace activado: se ofrece apenas estén sus credenciales. Se apaga en Configuración.

## Sin verificar contra BPN

La documentación no define esto y hay que probarlo con credenciales de prueba:

- Que los montos van en centavos.
- Dónde viene el identificador de la orden al crearla.
- Los estados además de `SUCCESS` y `APPROVED`.
- Los campos de medio de pago en la consulta.

## Fuera de alcance

- Cobro en cuentas distintas por organización (OAuth `authorization_code`).
- Conciliación automática programada.
- Devoluciones por API.
