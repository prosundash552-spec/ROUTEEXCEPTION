
import React, { useEffect, useState } from 'react';

const API = 'http://localhost:5000/api';

export default function App() {
  const [approved, setApproved] = useState(false);
  const [shipments, setShipments] = useState([]);
  const [selected, setSelected] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    shipmentId: '',
    status: 'In transit',
    customerMessage: '',
    driverNote: ''
  });

  // Load all shipments
  async function loadShipments() {
    try {
      const response = await fetch(`${API}/shipments`);

      if (!response.ok) {
        throw new Error('Could not load shipments');
      }

      const data = await response.json();
      setShipments(data);

      if (!selected && data.length) {
        setSelected(data[0]);
      }
    } catch {
      setError('Backend connection failed. Check that the backend is running.');
    }
  }

  useEffect(() => {
    loadShipments();
  }, []);

  // Create shipment
  async function createShipment(e) {
    e.preventDefault();
    setError('');

    try {
      const response = await fetch(`${API}/shipments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Creation failed');
      }

      setForm({
        shipmentId: '',
        status: 'In transit',
        customerMessage: '',
        driverNote: ''
      });

      await loadShipments();
      setSelected(data.shipment);
      setResult(null);

      alert('Shipment created successfully!');
    } catch (err) {
      setError(err.message);
    }
  }

  // Investigate shipment
  async function investigate() {
    if (!selected) return;

    setLoading(true);
    setApproved(false);
    setResult(null);
    setError('');

    try {
      const response = await fetch(`${API}/investigate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(selected)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Investigation failed');
      }

      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Upload tracking CSV
  async function uploadTracking(e) {
    const file = e.target.files[0];

    if (!file || !selected) return;

    const formData = new FormData();
    formData.append('trackingFile', file);

    setError('');

    try {
      const response = await fetch(
        `${API}/shipments/${encodeURIComponent(selected.shipmentId)}/tracking`,
        {
          method: 'POST',
          body: formData
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Tracking upload failed');
      }

      setSelected(data.shipment);
      await loadShipments();
      setSelected(data.shipment);
      setResult(null);

      alert('Tracking uploaded successfully!');
    } catch (err) {
      setError(err.message);
    }

    e.target.value = '';
  }

  async function uploadPhoto(e) {
    const file = e.target.files[0];

    if (!file || !selected) return;

    const formData = new FormData();
    formData.append('photo', file);

    setError('');

    try {
      const response = await fetch(
        `${API}/shipments/${encodeURIComponent(selected.shipmentId)}/evidence/photo`,
        {
          method: 'POST',
          body: formData
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Photo upload failed');
      }

      setSelected(data.shipment);
      await loadShipments();
      setSelected(data.shipment);

      alert('Delivery photo uploaded successfully!');
    } catch (err) {
      setError(err.message);
    }

    e.target.value = '';
  }

async function uploadAudio(e) {
  const file = e.target.files[0];
  if (!file || !selected) return;

  const data = new FormData();
  data.append('audio', file);

  try {
    const response = await fetch(
      `${API}/shipments/${selected.shipmentId || selected.id}/evidence/audio`,
      { method: 'POST', body: data }
    );

    const result = await response.json();

    if (!response.ok) throw new Error(result.error);

    alert('Driver voice note uploaded successfully!');
  } catch (error) {
    alert(error.message || 'Audio upload failed');
  }

  e.target.value = '';
}



  return (
    <main className="page">

      <header>
        <div className="eyebrow">LAST-MILE LOGISTICS · DEMO</div>

        <h1>
          ROUTE<span>EXCEPTION</span>
        </h1>

        <p>
          Shipment exception investigation and customer update assistant
        </p>
      </header>

      {error && (
        <section className="panel">
          {error}
        </section>
      )}

      {/* Create Shipment */}
      <section className="panel">
        <h2>Create New Shipment</h2>

        <form onSubmit={createShipment}>
          <label>Shipment ID</label>

          <input
            required
            value={form.shipmentId}
            placeholder="Example: RX-2049"
            onChange={e =>
              setForm({ ...form, shipmentId: e.target.value })
            }
          />

          <label>Shipment status</label>

          <select
            value={form.status}
            onChange={e =>
              setForm({ ...form, status: e.target.value })
            }
          >
            <option>In transit</option>
            <option>Out for delivery</option>
            <option>Delivered</option>
            <option>Delayed</option>
          </select>

          <label>Customer complaint</label>

          <textarea
            value={form.customerMessage}
            onChange={e =>
              setForm({ ...form, customerMessage: e.target.value })
            }
            placeholder="Enter customer complaint"
          />

          <label>Driver note</label>

          <textarea
            value={form.driverNote}
            onChange={e =>
              setForm({ ...form, driverNote: e.target.value })
            }
            placeholder="Enter driver observation"
          />

          <button type="submit">
            Create Shipment
          </button>
        </form>
      </section>

      {/* Shipment Dashboard */}
      <section className="grid">

        <article className="panel">
          <h2>Shipment Records</h2>

          {shipments.map(shipment => (
            <button
              key={shipment.shipmentId}
              type="button"
              onClick={() => {
                setSelected(shipment);
                setResult(null);
              }}
            >
              {shipment.shipmentId} — {shipment.status}
            </button>
          ))}
        </article>

        <article className="panel">
          <h2>Shipment Overview</h2>

          {selected ? (
            <>
              <h3>{selected.shipmentId}</h3>

              <p>Status: {selected.status}</p>

              <p>
                Customer: {selected.customerMessage || 'No complaint entered'}
              </p>

              <p>
                Driver: {selected.driverNote || 'No driver note entered'}
              </p>

              {/* Tracking CSV Upload */}
<div className="upload-box">
  <h3>Upload Tracking CSV</h3>
  <input
    type="file"
    accept=".csv,text/csv"
    onChange={uploadTracking}
  />
</div>

<h3>Upload Delivery Photo</h3>

<input
  type="file"
  accept="image/jpeg,image/png,image/webp"
  onChange={uploadPhoto}
/>

<div className="upload-box">
  <label><b>Driver Voice Note (Audio)</b></label>
  <input
    type="file"
    accept="audio/*"
    onChange={uploadAudio}
  />
</div>


{selected.evidence?.filter(item => item.type === 'delivery_photo').map((photo, i) => (
  <p key={i}>
    Uploaded photo: {photo.originalName}
  </p>
))}


              <input
                type="file"
                accept=".csv"
                onChange={uploadTracking}
              />

              {/* Timeline */}
              <h3>Tracking Timeline</h3>

              {selected.events?.length ? (
                selected.events.map((event, i) => (
                  <p key={i}>
                    {event.time} — {event.event} — {event.status}
                  </p>
                ))
              ) : (
                <p>No tracking events uploaded yet.</p>
              )}

              <button
                onClick={investigate}
                disabled={loading}
              >
                {loading ? 'Investigating...' : 'Investigate Shipment'}
              </button>
            </>
          ) : (
            <p>No shipment selected.</p>
          )}
        </article>

      </section>

           {/* Investigation Results */}
      {result && (
        <section className="panel">
          <h2>Investigation Result</h2>

          <p>
            <b>Exception:</b> {result.exceptionType}
          </p>

          <p>
            <b>Priority:</b> {result.priority}
          </p>

          <h3>Evidence Findings</h3>

          <ul>
            {result.findings?.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>

          <h3>Recommended Action</h3>
          <p>{result.recommendedAction}</p>

          <h3>Customer Update</h3>
          <p>{result.customerUpdate}</p>
        </section>
      )}

      {/* Dispatcher Approval */}
      {result && (
        <section className="panel">
          <h2>Dispatcher Action Center</h2>

          <p><b>Shipment:</b> {selected?.id}</p>

          <h3>Recommended Action</h3>
          <p>{result.recommendedAction}</p>

          <h3>Customer Update Preview</h3>
          <p>{result.customerUpdate}</p>

          <button
            onClick={() => setApproved(true)}
            disabled={approved}
          >
            {approved ? "Action Approved ✓" : "Approve Recommended Action"}
          </button>

          {approved && (
            <p>Dispatcher approval recorded successfully.</p>
          )}
        </section>
      )}

      <footer>
        ROUTEEXCEPTION · Functional MVP
      </footer>

    </main>
  );
}