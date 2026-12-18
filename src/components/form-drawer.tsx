"use client";

import {
  Button,
  Drawer,
  Modal,
  Space,
  type FormInstance,
} from "@arco-design/web-react";
import { useTranslations } from "next-intl";
import { useRef, useState, type ReactNode, type RefObject } from "react";

/** Keeps the list mounted while editing and returns focus to the control that opened it. */
export function useFormDrawer({
  pending,
  onReset,
  fallback,
}: {
  pending: boolean;
  onReset: () => void;
  fallback?: RefObject<HTMLElement | null>;
}) {
  const t = useTranslations("forms");
  const [visible, setVisible] = useState(false);
  const [dirty, setDirty] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);

  function openFrom(event: Event) {
    trigger.current =
      event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    setDirty(false);
    setVisible(true);
  }
  function close() {
    if (pending) return;
    if (!dirty) {
      setVisible(false);
      return;
    }
    Modal.confirm({
      title: t("discardTitle"),
      content: t("discardDescription"),
      okText: t("discardAction"),
      cancelText: t("keepEditing"),
      onOk: () => setVisible(false),
    });
  }
  function complete() {
    setDirty(false);
    setVisible(false);
  }
  function afterClose() {
    onReset();
    const target = trigger.current?.isConnected
      ? trigger.current
      : fallback?.current;
    target?.focus();
  }
  return {
    visible,
    dirty,
    openFrom,
    markDirty: () => setDirty(true),
    close,
    complete,
    afterClose,
  };
}

export function focusFormError(form: FormInstance, field: string | undefined) {
  if (!field) return;
  const keys = Object.keys(form.getFieldsValue());
  const name =
    keys.find(
      (key) =>
        field === key ||
        field.startsWith(`${key}.`) ||
        field.endsWith(`.${key}`),
    ) ?? field;
  requestAnimationFrame(() => {
    form.scrollToField(name, { block: "center" });
    document.getElementById(`${name}_input`)?.focus();
  });
}

export function FormDrawer({
  title,
  visible,
  pending,
  submitLabel,
  submitDisabled,
  width = 520,
  onClose,
  onSubmit,
  afterClose,
  afterOpen,
  children,
}: {
  title: string;
  visible: boolean;
  pending: boolean;
  submitLabel: string;
  submitDisabled?: boolean;
  width?: 520 | 640;
  onClose: () => void;
  onSubmit: () => void;
  afterClose: () => void;
  afterOpen?: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("forms");
  return (
    <Drawer
      title={title}
      visible={visible}
      width={`min(${width}px, 100vw)`}
      onCancel={onClose}
      afterClose={afterClose}
      afterOpen={afterOpen}
      focusLock
      autoFocus={false}
      unmountOnExit
      footer={
        <Space wrap>
          <Button disabled={pending} onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            type="primary"
            loading={pending}
            disabled={submitDisabled}
            onClick={onSubmit}
          >
            {submitLabel}
          </Button>
        </Space>
      }
    >
      {children}
    </Drawer>
  );
}
