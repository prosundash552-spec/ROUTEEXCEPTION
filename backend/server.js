import multer from 'multer';
import { parse } from 'csv-parse/sync';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import OpenAI from 'openai';
const nexus = new OpenAI({
  apiKey: process.env.NEXUS_API_KEY,
  baseURL: process.env.NEXUS_BASE_URL
});
const app = express();
const PORT = 5000;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDirectory = path.join(__dirname, 'data');
const dataFile = path.join(dataDirectory, 'shipments.json');

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json({ limit: '5mb' }));
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.originalname.toLowerCase().endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed.'));
    }
  }
});

const evidenceDirectory = path.join(process.cwd(), 'uploads');

fs.mkdirSync(evidenceDirectory, { recursive: true });

const evidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG and WEBP photos are allowed.'));
    }
  }
});

const sample = {
  shipmentId: 'RX-2048',
  status: 'Delivered',
  deliveredAt: '6:42 PM',
  customerMessage: 'I have not received my parcel.',
  driverNote: 'Customer was unavailable, so I left the parcel with security.',
  photoNote: 'Photo appears to show a gate. The correct delivery location has not been verified.',
  events: [
    { time: '4:10 PM', event: 'Shipment out for delivery' },
    { time: '5:25 PM', event: 'Driver attempted delivery' },
    { time: '6:42 PM', event: 'Marked delivered' }
  ]
};

async function readShipments() {
  await fs.promises.mkdir(dataDirectory, { recursive: true });

  try {
    const content = await fs.promises.readFile(dataFile, 'utf8');
    return JSON.parse(content);
  } catch {
    const initial = [sample];
    await fs.promises.writeFile(dataFile, JSON.stringify(initial, null, 2));
    return initial;
  }
}

async function saveShipments(shipments) {
  await fs.promises.writeFile(dataFile, JSON.stringify(shipments, null, 2));
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ROUTEEXCEPTION API' });
});

app.get('/api/sample', (_req, res) => {
  res.json(sample);
});

app.get('/api/shipments', async (_req, res) => {
  try {
    res.json(await readShipments());
  } catch {
    res.status(500).json({ error: 'Could not load shipments.' });
  }
});

app.post('/api/shipments', async (req, res) => {
  try {
    const { shipmentId, status, customerMessage, driverNote } = req.body;

    if (!shipmentId || !shipmentId.trim()) {
      return res.status(400).json({ error: 'Shipment ID is required.' });
    }

    const shipments = await readShipments();

    if (shipments.some(s => s.shipmentId === shipmentId.trim())) {
      return res.status(409).json({ error: 'This shipment ID already exists.' });
    }

    const shipment = {
      shipmentId: shipmentId.trim(),
      status: status || 'In transit',
      customerMessage: customerMessage || '',
      driverNote: driverNote || '',
      photoNote: '',
      events: [],
      createdAt: new Date().toISOString()
    };

    shipments.push(shipment);
    await saveShipments(shipments);

    res.status(201).json({
      message: 'Shipment created successfully.',
      shipment
    });
  } catch {
    res.status(500).json({ error: 'Could not save shipment.' });
  }
});



app.post('/api/investigate', async (req, res) => {
  try {
    if (!process.env.NEXUS_API_KEY) {
      return res.status(500).json({
        error: 'Nexus API key is missing in backend/.env'
      });
    }

    const shipment = req.body;

    const shipments = await readShipments();
    const storedShipment = shipments.find(
      s => s.shipmentId === shipment.shipmentId ||
           s.id === shipment.id
    );

    const evidence = storedShipment?.evidence || [];
    const photo = [...evidence]
      .reverse()
      .find(item => item.type === 'delivery_photo');
      const audio = [...evidence]
  .reverse()
  .find(item => item.type === 'driver_audio');

    const messages = [];

    const prompt = `
Investigate this shipment using the supplied evidence.

Shipment: ${shipment.shipmentId || shipment.id || 'Unknown'}
Status: ${shipment.status || 'Unknown'}
Customer complaint: ${shipment.customerMessage || shipment.customerComplaint || shipment.complaint || 'Not provided'}
Driver note: ${shipment.driverNote || 'Not provided'}
Tracking timeline: ${JSON.stringify(shipment.events || [])}

${photo ? 'A delivery photo is attached. Inspect what is visibly shown.' : 'No delivery photo is available.'}
${audio ? 'A driver audio recording is attached. Analyse the audio and extract the driver’s actual statement.' : 'No driver audio recording is available.'}

Tasks:
1. Reconstruct the timeline.
2. Identify contradictions between tracking, complaint, driver note and photo.
3. Classify: Address issue, Customer unavailable, Damaged, Wrong delivery, Delayed, or No confirmed exception.
4. Assign Low, Medium, High or Critical priority.
5. Recommend an evidence-based next action.
6. Write a neutral customer update.

Do not invent evidence. A different-looking gate alone does not prove wrong delivery.
Return valid JSON only:
{
 "exceptionType": "",
 "priority": "",
 "findings": [],
 "recommendedAction": "",
 "customerUpdate": ""
}`;

    messages.push({
      role: 'user',
      content: [{ type: 'text', text: prompt }]
    });

    if (photo) {
      const filePath = path.join(evidenceDirectory, photo.filename);

      if (fs.existsSync(filePath)) {
        const imageData = fs.readFileSync(filePath).toString('base64');

        messages[0].content.push({
          type: 'image_url',
          image_url: {
            url: `data:${photo.mimeType};base64,${imageData}`
          }
        });
      }
    }
  
  
    if (audio) {
  const audioPath = path.join(evidenceDirectory, audio.filename);

  if (fs.existsSync(audioPath)) {
    const audioFormat = path.extname(audio.filename)
      .replace('.', '')
      .toLowerCase();

    if (!['mp3', 'wav'].includes(audioFormat)) {
      return res.status(400).json({
        error: 'Please upload driver audio in MP3 or WAV format.'
      });
    }

    const audioData = fs.readFileSync(audioPath).toString('base64');

    messages[0].content.push({
      type: 'input_audio',
      input_audio: {
        data: audioData,
        format: audioFormat
      }
    });
  }
} 
    const completion = await nexus.chat.completions.create({
      model: process.env.NEXUS_MODEL || 'gpt-5-nano',
      messages: [
        {
          role: 'system',
          content: 'You are a careful logistics investigation AI. Return valid JSON only.'
        },
        ...messages
      ],
      temperature: 0.2
    });

    const answer = completion.choices[0].message.content;
    const cleaned = answer.replace(/```json/gi, '').replace(/```/g, '').trim();

    res.json(JSON.parse(cleaned));

  } catch (error) {
    console.error('Nexus AI investigation error:', error);
    res.status(500).json({
      error: error.message || 'AI investigation failed.'
    });
  }
});


app.post(
  '/api/shipments/:shipmentId/tracking',
  upload.single('trackingFile'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please upload a CSV file.' });
      }

      const records = parse(req.file.buffer.toString('utf8'), {
        columns: true,
        skip_empty_lines: true,
        trim: true
      });

      const required = ['shipment_id', 'event_time', 'event', 'status'];
      const headers = Object.keys(records[0] || {});

      if (!required.every(header => headers.includes(header))) {
        return res.status(400).json({
          error: 'CSV must contain shipment_id,event_time,event,status columns.'
        });
      }

      const shipmentId = req.params.shipmentId;
      const shipments = await readShipments();
      const shipment = shipments.find(s => s.shipmentId === shipmentId);

      if (!shipment) {
        return res.status(404).json({ error: 'Shipment not found.' });
      }

      const matchingRecords = records.filter(
        row => row.shipment_id === shipmentId
      );

      if (!matchingRecords.length) {
        return res.status(400).json({
          error: 'No tracking records found for this shipment ID.'
        });
      }

      const events = matchingRecords.map(row => {
        const timestamp = Date.parse(row.event_time);

        if (Number.isNaN(timestamp) || !row.event || !row.status) {
          throw new Error('Invalid tracking record. Check event_time, event and status.');
        }

        return {
          timestamp,
          time: row.event_time,
          event: row.event,
          status: row.status
        };
      });

      events.sort((a, b) => a.timestamp - b.timestamp);

      shipment.events = events.map(({ time, event, status }) => ({
        time,
        event,
        status
      }));

      shipment.status = events[events.length - 1].status;

      await saveShipments(shipments);

      res.json({
        message: 'Tracking uploaded and timeline reconstructed.',
        shipment
      });
    } catch (error) {
      res.status(400).json({ error: error.message || 'CSV processing failed.' });
    }
  }
);

app.post(
  '/api/shipments/:shipmentId/evidence/photo',
  evidenceUpload.single('photo'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: 'Please select a delivery photo.'
        });
      }

      const shipments = await readShipments();

      const shipment = shipments.find(
        s => s.shipmentId === req.params.shipmentId
      );

      if (!shipment) {
        return res.status(404).json({
          error: 'Shipment not found.'
        });
      }

      const extensions = {
        'image/jpeg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp'
      };

      const filename =
        randomUUID() + extensions[req.file.mimetype];

      const filePath = path.join(evidenceDirectory, filename);

      fs.writeFileSync(filePath, req.file.buffer);

      if (!shipment.evidence) {
        shipment.evidence = [];
      }

      shipment.evidence.push({
        type: 'delivery_photo',
        filename,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        uploadedAt: new Date().toISOString()
      });

      await saveShipments(shipments);

      res.json({
        message: 'Delivery photo uploaded successfully.',
        shipment
      });

    } catch (error) {
      res.status(400).json({
        error: error.message || 'Photo upload failed.'
      });
    }
  }
);

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/webm',
      'audio/ogg',
      'audio/mp4',
      'audio/x-m4a'
    ];

    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported audio format.'));
    }
  }
});

app.post(
  '/api/shipments/:shipmentId/evidence/audio',
  audioUpload.single('audio'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: 'Please select an audio file.'
        });
      }

      const shipments = await readShipments();

      const shipment = shipments.find(
        s => s.shipmentId === req.params.shipmentId ||
             s.id === req.params.shipmentId
      );

      if (!shipment) {
        return res.status(404).json({
          error: 'Shipment not found.'
        });
      }

      const extensions = {
        'audio/mpeg': '.mp3',
        'audio/mp3': '.mp3',
        'audio/wav': '.wav',
        'audio/webm': '.webm',
        'audio/ogg': '.ogg',
        'audio/mp4': '.m4a',
        'audio/x-m4a': '.m4a'
      };

      const filename = randomUUID() + extensions[req.file.mimetype];
      fs.writeFileSync(
        path.join(evidenceDirectory, filename),
        req.file.buffer
      );

      if (!shipment.evidence) shipment.evidence = [];

      shipment.evidence.push({
        type: 'driver_audio',
        filename,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        uploadedAt: new Date().toISOString()
      });

      await saveShipments(shipments);

      res.json({
        message: 'Driver audio uploaded successfully.',
        shipment
      });
    } catch (error) {
      res.status(400).json({
        error: error.message || 'Audio upload failed.'
      });
    }
  }
);

app.listen(PORT, () => {
  console.log(`ROUTEEXCEPTION backend running at http://localhost:${PORT}`);
});
