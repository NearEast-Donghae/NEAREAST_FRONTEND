import { useId, type ChangeEvent } from "react";
import styles from "./form-field.module.css";

type FormFieldProps = {
  name: string;
  label: string;
  type: "email" | "password" | "text";
  autoComplete: string;
  value: string;
  maxLength?: number;
  placeholder?: string;
  hint?: string;
  errorMessage?: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

/** 라벨 · 입력칸 · 안내(또는 오류) 문구를 한 묶음으로 보여 주는 입력칸 */
export function FormField({ name, label, hint, errorMessage, ...inputProps }: FormFieldProps) {
  const fieldId = useId();
  const descriptionId = `${fieldId}-description`;
  const labelId = `${fieldId}-label`;
  const description = errorMessage ?? hint;

  return (
    <label className={styles.field}>
      <span id={labelId}>{label}</span>
      <input
        name={name}
        aria-labelledby={labelId}
        aria-invalid={errorMessage !== undefined}
        aria-describedby={description ? descriptionId : undefined}
        {...inputProps}
      />
      {description && (
        <small id={descriptionId} className={errorMessage ? styles.error : styles.hint}>
          {description}
        </small>
      )}
    </label>
  );
}
