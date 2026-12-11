import { useState } from 'react';

import { Button, ConfirmDialog, ErrorMessage, Loader, Modal, Page, TextField, useToast } from '../ui';
import styles from './SandboxPage.module.scss';

/** A playground for the UI kit, as in the original app. */
export default function SandboxPage() {
  const notify = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState('Sandbox modal');
  const [toastText, setToastText] = useState('Sandbox notification');

  return (
    <Page title="Sandbox" subtitle="This page is for trying out the UI kit components.">
      <section className={styles.section}>
        <h2>Buttons</h2>
        <div className={styles.row}>
          <Button onClick={() => notify('Primary clicked')}>Primary</Button>
          <Button variant="inverse" onClick={() => notify('Inverse clicked')}>
            Inverse
          </Button>
          <Button variant="danger" onClick={() => notify('Danger clicked')}>
            Danger
          </Button>
          <Button disabled>Disabled</Button>
          <Button variant="inverse" to="/blogs">
            Link button
          </Button>
          <Button href="https://github.com/erkjbro/verbose-octo-blog">Anchor button</Button>
        </div>
      </section>

      <section className={styles.section}>
        <h2>Modal</h2>
        <div className={styles.row}>
          <TextField label="Modal title" value={modalTitle} onChange={(e) => setModalTitle(e.target.value)} />
          <Button onClick={() => setModalOpen(true)}>Show modal</Button>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>
            Show confirm dialog
          </Button>
        </div>
      </section>

      <section className={styles.section}>
        <h2>Notification</h2>
        <div className={styles.row}>
          <TextField label="Message" value={toastText} onChange={(e) => setToastText(e.target.value)} />
          <Button onClick={() => notify(toastText || '(empty)')}>Show notification</Button>
        </div>
      </section>

      <section className={styles.section}>
        <h2>Feedback</h2>
        <ErrorMessage message="This is what an error looks like." onRetry={() => notify('Retry clicked')} />
        <Loader />
      </section>

      <Modal
        open={modalOpen}
        title={modalTitle}
        onClose={() => setModalOpen(false)}
        actions={<Button onClick={() => setModalOpen(false)}>Close</Button>}
      >
        <p>Press Escape, click the backdrop, or use the button to close.</p>
      </Modal>
      <ConfirmDialog
        open={confirmOpen}
        title="Are you sure?"
        message={<p>Nothing will actually be deleted.</p>}
        confirmLabel="Do it"
        onConfirm={() => {
          setConfirmOpen(false);
          notify('Confirmed!');
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </Page>
  );
}
