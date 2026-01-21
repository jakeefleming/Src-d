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
  
  const { coverage, followUpUrgency, responseHealth, lastOutreachAt, recommendedAction, statusColor, statusDot } = metrics;
  
  // Determine border color based on status
  const borderColorClass = {
    red: 'border-l-red-500',
    yellow: 'border-l-yellow-500',
    green: 'border-l-green-500',
  }[statusColor] || 'border-l-gray-300';
  
  return (
    <div className={`bg-white rounded-xl shadow p-6 border-l-4 ${borderColorClass}`}>
      <div className="flex items-start justify-between mb-4">
        <h2 className="text-lg font-semibold text-gray-900">Outreach Summary</h2>
        <span className="text-2xl" aria-label={`Status: ${statusColor}`}>{statusDot}</span>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Outreach Coverage */}
        <div className="space-y-1">
          <div className="text-sm font-medium text-gray-700">Outreach Coverage</div>
          <div className="text-base text-gray-900">
            {coverage.total} contact{coverage.total !== 1 ? 's' : ''} · {coverage.outreached} outreached · {coverage.noContact} not contacted
          </div>
          {coverage.outreached > 0 && (
            <div className="text-xs text-gray-500 mt-1">
              {coverage.sent} sent · {coverage.responded} responded · {coverage.meetingScheduled} meeting{coverage.meetingScheduled !== 1 ? 's' : ''}
            </div>
          )}
        </div>
        
        {/* Follow-Up Urgency */}
        <div className="space-y-1">
          <div className="text-sm font-medium text-gray-700">Follow-Up Urgency</div>
          {followUpUrgency.overdue === 0 && followUpUrgency.dueSoon === 0 ? (
            <div className="text-base text-gray-900">All follow-ups on track ✓</div>
          ) : (
            <div className="text-base text-gray-900">
              {followUpUrgency.overdue > 0 && (
                <span className="text-red-600">🔴 {followUpUrgency.overdue} overdue</span>
              )}
              {followUpUrgency.overdue > 0 && followUpUrgency.dueSoon > 0 && ' · '}
              {followUpUrgency.dueSoon > 0 && (
                <span className="text-yellow-600">🟡 {followUpUrgency.dueSoon} due soon</span>
              )}
            </div>
          )}
        </div>
        
        {/* Response Health */}
        <div className="space-y-1">
          <div className="text-sm font-medium text-gray-700">Response Health</div>
          <div className="text-base text-gray-900">
            {responseHealth.responded} response{responseHealth.responded !== 1 ? 's' : ''} · {responseHealth.notInterested} not interested
          </div>
        </div>
        
        {/* Last Outreach Activity */}
        <div className="space-y-1">
          <div className="text-sm font-medium text-gray-700">Last Outreach Activity</div>
          {lastOutreachAt ? (
            <div className="text-base text-gray-900">
              Last outreach sent {formatRelativeTime(lastOutreachAt)}
            </div>
          ) : (
            <div className="text-base text-gray-500">No outreach sent yet</div>
          )}
        </div>
        
        {/* Next Recommended Action */}
        <div className="space-y-1 md:col-span-2 lg:col-span-3">
          <div className="text-sm font-medium text-gray-700">Next Recommended Action</div>
          <div className="text-base text-gray-900">{recommendedAction}</div>
        </div>
      </div>
    </div>
  );
}
