import ContactOutreach from '../models/ContactOutreach.js';
import OutreachEvent from '../models/OutreachEvent.js';

function assertDBConnected() {
  if (!ContactOutreach.db?.client?.topology?.isConnected?.() && !process.env.MONGODB_URI) {
    const err = new Error('Database not connected. Set MONGODB_URI to enable persistence.');
    err.status = 503;
    throw err;
  }
}

export async function getCompanyOutreach(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId;
    const companyId = req.params.companyId;

    const outreachRecords = await ContactOutreach.find({ userId, companyId });

    const contacts = outreachRecords.map(record => ({
      id: record._id,
      contactId: record.contactId,
      status: record.status,
      lastOutreachAt: record.lastOutreachAt,
      nextFollowUpAt: record.nextFollowUpAt,
      lastResponseAt: record.lastResponseAt,
    }));

    res.json({
      companyId,
      contacts,
    });
  } catch (err) {
    console.error('Failed to get company outreach:', err);
    next(err);
  }
}

export async function markOutreachSent(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId;
    const { companyId, contactId, sentAt, subject, body } = req.body;

    if (!companyId || !contactId || !sentAt) {
      return res.status(400).json({ message: 'companyId, contactId, and sentAt are required' });
    }

    const sentDate = new Date(sentAt);
    if (isNaN(sentDate.getTime())) {
      return res.status(400).json({ message: 'Invalid sentAt date format' });
    }

    let outreach = await ContactOutreach.findOne({ userId, companyId, contactId });
    if (!outreach) {
      outreach = await ContactOutreach.create({
        userId,
        companyId,
        contactId,
        status: 'SENT',
        lastOutreachAt: sentDate,
      });
    } else {
      if (!['NOT_INTERESTED', 'MEETING_SCHEDULED'].includes(outreach.status)) {
        outreach.status = 'SENT';
      }
      outreach.lastOutreachAt = sentDate;
      await outreach.save();
    }

    const sentEvent = await OutreachEvent.create({
      contactOutreachId: outreach._id,
      type: 'SENT',
      timestamp: sentDate,
      subject: subject || '',
      body: body || '',
    });

    res.json({
      id: outreach._id,
      status: outreach.status,
      lastOutreachAt: outreach.lastOutreachAt,
      event: {
        id: sentEvent._id,
        type: sentEvent.type,
        timestamp: sentEvent.timestamp,
        subject: sentEvent.subject,
        body: sentEvent.body,
      },
    });
  } catch (err) {
    console.error('Failed to mark as sent:', err);
    next(err);
  }
}
