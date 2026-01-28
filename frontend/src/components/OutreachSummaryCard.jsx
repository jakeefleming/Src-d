import { useMemo } from 'react';

/**
 * Computes outreach summary metrics from contact outreach data
 */
function computeSummaryMetrics(contacts, outreachData) {
  // If we have structured outreach data from backend, use it
  if (outreachData?.contacts) {
    const outreachContacts = outreachData.contacts;
    const now = new Date();
    
    // Outreach Coverage
    const total = outreachContacts.length;
    const sent = outreachContacts.filter(c => 
      c.status === 'SENT' || c.actualStatus === 'SENT'
    ).length;
    const responded = outreachContacts.filter(c => 
      c.status === 'RESPONDED' || c.actualStatus === 'RESPONDED'
    ).length;
    const meetingScheduled = outreachContacts.filter(c => 
      c.status === 'MEETING_SCHEDULED' || c.actualStatus === 'MEETING_SCHEDULED'
    ).length;
    const noContact = outreachContacts.filter(c => 
      c.status === 'NO_CONTACT' || c.actualStatus === 'NO_CONTACT'
    ).length;
    const outreached = sent + responded + meetingScheduled;
    
    // Follow-Up Urgency
    const overdue = outreachContacts.filter(c => {
      if (!c.nextFollowUpAt) return false;
      return new Date(c.nextFollowUpAt) < now;
    }).length;
    
    const dueSoon = outreachContacts.filter(c => {
      if (!c.nextFollowUpAt) return false;
      const followUpDate = new Date(c.nextFollowUpAt);
      const diffDays = (followUpDate - now) / (1000 * 60 * 60 * 24);
      return diffDays >= 0 && diffDays <= 7;
    }).length;
    
    // Response Health
    const notInterested = outreachContacts.filter(c => 
      c.status === 'NOT_INTERESTED' || c.actualStatus === 'NOT_INTERESTED'
    ).length;
    
    // Last Outreach Activity
    const lastOutreachDates = outreachContacts
      .filter(c => c.lastOutreachAt)
      .map(c => new Date(c.lastOutreachAt))
      .sort((a, b) => b - a);
    const lastOutreachAt = lastOutreachDates[0] || null;
    
    // Next Recommended Action
    let recommendedAction = 'No immediate action needed';
    let actionContactName = null;
    
    if (overdue > 0) {
      // Find first contact with overdue follow-up
      const overdueContact = outreachContacts.find(c => {
        if (!c.nextFollowUpAt) return false;
        return new Date(c.nextFollowUpAt) < now;
      });
      // Try to get contact name from outreach data or contacts array
      const contactInfo = contacts.find(ct => ct.id === overdueContact?.contactId);
      actionContactName = contactInfo?.name || overdueContact?.contactId || 'contact';
      recommendedAction = `Follow up with ${actionContactName}`;
    } else if (dueSoon > 0) {
      recommendedAction = 'Follow up due soon';
    } else if (noContact > 0) {
      recommendedAction = 'Reach out to remaining contacts';
    }
    
    // Overall Status
    let statusColor = 'green';
    let statusDot = '🟢';
    if (overdue > 0) {
      statusColor = 'red';
      statusDot = '🔴';
    } else if (dueSoon > 0) {
      statusColor = 'yellow';
      statusDot = '🟡';
    }
    
    return {
      coverage: {
        total,
        outreached,
        noContact,
        sent,
        responded,
        meetingScheduled,
      },
      followUpUrgency: {
        overdue,
        dueSoon,
      },
      responseHealth: {
        responded,
        notInterested,
      },
      lastOutreachAt,
      recommendedAction,
      statusColor,
      statusDot,
    };
  }
  
  // Fallback: compute from basic contacts array (simple status mapping)
  const total = contacts.length;
  const noContact = contacts.filter(c => 
    c.status === 'No Contact' || !c.status
  ).length;
  const reachedOut = contacts.filter(c => 
    c.status === 'Reached Out' || c.status === 'In Contact'
  ).length;
  
  // Basic fallback metrics
  return {
    coverage: {
      total,
      outreached: reachedOut,
      noContact,
      sent: reachedOut,
      responded: 0,
      meetingScheduled: 0,
    },
    followUpUrgency: {
      overdue: 0,
      dueSoon: 0,
    },
    responseHealth: {
      responded: 0,
      notInterested: 0,
    },
    lastOutreachAt: null,
    recommendedAction: noContact > 0 ? 'Reach out to remaining contacts' : 'No immediate action needed',
    statusColor: 'green',
    statusDot: '🟢',
  };
}

function formatRelativeTime(date) {
  if (!date) return null;
  
  const now = new Date();
  const diffMs = now - date;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  
  if (diffDays > 0) {
    return `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;
  } else if (diffHours > 0) {
    return `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;
  } else if (diffMinutes > 0) {
    return `${diffMinutes} minute${diffMinutes !== 1 ? 's' : ''} ago`;
  } else {
    return 'just now';
  }
}

export default function OutreachSummaryCard({ contacts = [], outreachData = null }) {
  const metrics = useMemo(() => {
    return computeSummaryMetrics(contacts, outreachData);
  }, [contacts, outreachData]);
  
  const { coverage, followUpUrgency, responseHealth, lastOutreachAt, recommendedAction, statusColor } = metrics;
  const lastActivityText = lastOutreachAt ? formatRelativeTime(new Date(lastOutreachAt)) : null;
  
  // Status pill text and styling
  const statusPillConfig = {
    red: { text: 'Overdue', bg: 'bg-red-50', textColor: 'text-red-700', border: 'border-red-200' },
    yellow: { text: 'Due soon', bg: 'bg-yellow-50', textColor: 'text-yellow-700', border: 'border-yellow-200' },
    green: { text: 'On track', bg: 'bg-green-50', textColor: 'text-green-700', border: 'border-green-200' },
  };
  const pill = statusPillConfig[statusColor] || statusPillConfig.green;
  
  // Calculate totals for KPI tiles
  const totalFollowUps = followUpUrgency.overdue + followUpUrgency.dueSoon;
  const totalResponses = responseHealth.responded;
  
  return (
    <div className="bg-white rounded-xl shadow p-5">
      {/* Header Row */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-gray-900">Outreach Summary</h2>
          <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${pill.bg} ${pill.textColor} ${pill.border}`}>
            {pill.text}
          </span>
        </div>
        <div className="text-xs text-gray-500">
          {lastActivityText ? `Last activity: ${lastActivityText}` : 'No outreach yet'}
        </div>
      </div>
      
      {/* KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
        {/* Tile 1: Contacts */}
        <div className="bg-gray-50 rounded-lg p-4">
          <div className="text-3xl font-bold text-gray-900 mb-1">
            {coverage.total}
          </div>
          <div className="text-sm font-medium text-gray-700">Contacts</div>
        </div>
        
        {/* Tile 2: Outreached */}
        <div className="bg-gray-50 rounded-lg p-4">
          <div className="text-3xl font-bold text-gray-900 mb-1">
            {coverage.outreached}
          </div>
          <div className="text-sm font-medium text-gray-700 mb-1">Outreached</div>
          {coverage.outreached > 0 && (
            <div className="text-xs text-gray-500">
              {coverage.sent} sent • {coverage.responded} responded • {coverage.meetingScheduled} meeting{coverage.meetingScheduled !== 1 ? 's' : ''}
            </div>
          )}
        </div>
        
        {/* Tile 3: Follow-ups */}
        <div className="bg-gray-50 rounded-lg p-4">
          <div className="text-3xl font-bold text-gray-900 mb-1">
            {totalFollowUps}
          </div>
          <div className="text-sm font-medium text-gray-700 mb-1">Follow-ups</div>
          <div className="text-xs text-gray-500">
            {followUpUrgency.overdue > 0 && (
              <span className="font-semibold text-red-600">🔴 {followUpUrgency.overdue} overdue</span>
            )}
            {followUpUrgency.overdue > 0 && followUpUrgency.dueSoon > 0 && ' • '}
            {followUpUrgency.dueSoon > 0 && (
              <span className="text-yellow-600">🟡 {followUpUrgency.dueSoon} due soon</span>
            )}
            {followUpUrgency.overdue === 0 && followUpUrgency.dueSoon === 0 && (
              <span>All on track ✓</span>
            )}
          </div>
        </div>
        
        {/* Tile 4: Responses */}
        <div className="bg-gray-50 rounded-lg p-4">
          <div className="text-3xl font-bold text-gray-900 mb-1">
            {totalResponses}
          </div>
          <div className="text-sm font-medium text-gray-700 mb-1">Responses</div>
          <div className="text-xs text-gray-500">
            {totalResponses} response{totalResponses !== 1 ? 's' : ''} • {responseHealth.notInterested} not interested
          </div>
        </div>
      </div>
      
      {/* Bottom Callout Bar */}
      <div className={`rounded-lg p-4 ${statusColor === 'red' ? 'bg-red-50' : statusColor === 'yellow' ? 'bg-yellow-50' : 'bg-gray-50'}`}>
        <div className="text-sm font-medium text-gray-700">
          Next action: <span className="text-gray-900">{recommendedAction}</span>
        </div>
      </div>
    </div>
  );
}
