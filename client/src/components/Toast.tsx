import React from 'react';

export interface ToastMsg {
  id: number;
  text: string;
  kind: 'success' | 'error' | 'info';
}

export function ToastList({ toasts }: { toasts: ToastMsg[] }) {
  return (
    <div className="toast-container">
      {toasts.map((msg) => (
        <div key={msg.id} className={`toast-item ${msg.kind}`}>
          {msg.text}
        </div>
      ))}
    </div>
  );
}
