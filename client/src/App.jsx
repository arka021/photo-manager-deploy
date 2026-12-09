import { useCallback, useEffect, useState } from 'react';
import {
  Box, Button, Card, CardActionArea, CardContent, Chip, Container,
  ImageList, ImageListItem, Stack, TextField, Typography,
} from '@mui/material';
import { api, uploadPhotos, API } from './api';

export default function App() {
  const [clients, setClients] = useState([]);
  const [selected, setSelected] = useState(null);
  const [name, setName] = useState('');

  const load = () => api('/clients').then(setClients);
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!name.trim()) return;
    await api('/clients', { method: 'POST', body: { name: name.trim() } });
    setName('');
    load();
  };

  if (selected) return <ClientView client={selected} onBack={() => setSelected(null)} />;

  return (
    <Container sx={{ py: 4 }}>
      <Typography variant="h4" gutterBottom>Photo Manager</Typography>
      <Stack direction="row" spacing={2} sx={{ mb: 3 }}>
        <TextField size="small" label="New client" value={name} onChange={(e) => setName(e.target.value)} />
        <Button variant="contained" onClick={create}>Add</Button>
      </Stack>
      <Stack spacing={1}>
        {clients.map((c) => (
          <Card key={c.id}>
            <CardActionArea onClick={() => setSelected(c)}>
              <CardContent>{c.name}</CardContent>
            </CardActionArea>
          </Card>
        ))}
      </Stack>
    </Container>
  );
}

function ClientView({ client, onBack }) {
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [newEvent, setNewEvent] = useState('');
  const [status, setStatus] = useState('');

  const loadEvents = () => api(`/clients/${client.id}/events`).then(setEvents);

  const loadPhotos = useCallback(() => {
    const q = eventId ? `?eventId=${eventId}` : '';
    return api(`/clients/${client.id}/photos${q}`).then((r) => setPhotos(r.items));
  }, [client.id, eventId]);

  useEffect(() => { loadEvents(); }, [client.id]);
  useEffect(() => { loadPhotos(); }, [loadPhotos]);

  // Poll while the worker is still generating thumbnails
  useEffect(() => {
    if (!photos.some((p) => p.status === 'queued')) return;
    const t = setTimeout(loadPhotos, 3000);
    return () => clearTimeout(t);
  }, [photos, loadPhotos]);

  const addEvent = async () => {
    if (!newEvent.trim()) return;
    await api(`/clients/${client.id}/events`, { method: 'POST', body: { name: newEvent.trim() } });
    setNewEvent('');
    loadEvents();
  };

  const handleUpload = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;

    // Batches of 10 keep each request well under the body limit for large originals
    let accepted = 0;
    let duplicates = 0;
    for (let i = 0; i < files.length; i += 10) {
      setStatus(`Uploading ${Math.min(i + 10, files.length)} / ${files.length}…`);
      const r = await uploadPhotos(client.id, files.slice(i, i + 10), eventId);
      accepted += r.accepted;
      duplicates += r.duplicates;
    }
    setStatus(`Uploaded ${accepted}, skipped ${duplicates} duplicates`);
    loadPhotos();
  };

  return (
    <Container sx={{ py: 4 }}>
      <Button onClick={onBack} sx={{ mb: 2 }}>← Clients</Button>
      <Typography variant="h5">{client.name}</Typography>

      <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ my: 2 }}>
        <Chip label="All" color={eventId === null ? 'primary' : 'default'} onClick={() => setEventId(null)} />
        {events.map((ev) => (
          <Chip
            key={ev.id}
            label={ev.name}
            color={eventId === ev.id ? 'primary' : 'default'}
            onClick={() => setEventId(ev.id)}
          />
        ))}
      </Stack>

      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
        <TextField size="small" label="New event (e.g. Mehendi)" value={newEvent}
          onChange={(e) => setNewEvent(e.target.value)} />
        <Button variant="outlined" onClick={addEvent}>Add event</Button>
        <Button variant="contained" component="label">
          Upload photos
          <input hidden multiple type="file" accept="image/*" onChange={handleUpload} />
        </Button>
      </Stack>

      {status && <Typography sx={{ mb: 2 }}>{status}</Typography>}

      <ImageList cols={5} gap={8}>
        {photos.map((p) => (
          <ImageListItem key={p.id}>
            {p.status === 'ready' ? (
              <img
                src={`${API}/photos/${p.id}/thumb`}
                alt={p.original_name}
                loading="lazy"
                style={{ height: 200, objectFit: 'cover' }}
              />
            ) : (
              <Box sx={{ height: 200, display: 'grid', placeItems: 'center', bgcolor: 'grey.200' }}>
                {p.status}
              </Box>
            )}
          </ImageListItem>
        ))}
      </ImageList>
    </Container>
  );
}
