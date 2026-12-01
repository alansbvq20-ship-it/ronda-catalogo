import { useId, useState } from "react";
import { formatArPhone, parseArPhone, PHONE_ERROR } from "./order-logic";

/**
 * Campo de celular argentino (lo usan "Mi pedido" en la tienda y "Nuevo pedido" en el panel).
 * Prefijo fijo "+54 9"; lo que se escribe se entiende "como sea" (0, 15, +54, espacios, guiones…) y debajo se
 * muestra en vivo cómo quedó. Al salir del campo se acomoda solo. La validez la decide parseArPhone.
 */
export function PhoneField({
  value,
  onChange,
  showError = false,
  previewLabel = "Te vamos a escribir al",
}: {
  value: string;
  onChange: (value: string) => void;
  /** Mostrar el error aunque todavía no se haya salido del campo (por ejemplo, al intentar enviar). */
  showError?: boolean;
  previewLabel?: string;
}) {
  const id = useId();
  const [left, setLeft] = useState(false); // ya salió del campo alguna vez
  const pretty = formatArPhone(value);
  const invalid = !parseArPhone(value);
  const showInvalid = invalid && (showError || (left && value.trim() !== ""));

  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="etiqueta text-crema/80">
        Celular (WhatsApp)
      </label>
      <div className="flex">
        <span aria-hidden="true" className="grid select-none place-items-center border border-r-0 border-oro/60 bg-panel px-3 text-sm font-medium tabular-nums text-crema/85">
          +54 9
        </span>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="11 2345 6789"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            setLeft(true);
            const tidy = formatArPhone(value, false);
            if (tidy) onChange(tidy); // lo deja prolijo: "11 2345-6789"
          }}
          aria-invalid={showInvalid}
          aria-describedby={`${id}-ayuda`}
          className="campo min-w-0 flex-1"
        />
      </div>
      {pretty && (
        <p className="text-sm text-oro">
          {previewLabel} <strong className="font-semibold tabular-nums">{pretty}</strong>
        </p>
      )}
      {showInvalid && (
        <p role="alert" className="text-sm font-medium text-red-300">
          {PHONE_ERROR}
        </p>
      )}
      <p id={`${id}-ayuda`} className="text-xs text-crema/70">
        Código de área sin 0 y número sin 15. Ej: 11 2345 6789 · 221 456 7890
      </p>
    </div>
  );
}
