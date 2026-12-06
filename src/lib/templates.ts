// Ready-made text slides for common moments in a service. Picked from "Templates" in the Show tab.
export interface SlideTemplate {
  id: string;
  name: string;
  group: 'Welcome' | 'Announcements' | 'Worship' | 'Word' | 'Giving and sacraments' | 'Livestream';
  themeId: string;
  title: string;
  body: string;
  logo?: boolean;
}

export const TEMPLATES: SlideTemplate[] = [
  { id: 'tp_welcome', group: 'Welcome', name: 'Welcome', themeId: 'th_flow', logo: true, title: 'Welcome', body: 'Welcome\nWe are glad you are here' },
  { id: 'tp_first_time', group: 'Welcome', name: 'First time here?', themeId: 'th_leaks', logo: true, title: 'First time here?', body: 'First time here?\nVisit the welcome desk after the service\n---\nConnect with us\nFill in a connect card or scan the code at the door' },
  { id: 'tp_phones', group: 'Welcome', name: 'Silence phones', themeId: 'th_midnight', title: 'Phones on silent', body: 'Please put your phone on silent\nThank you' },
  { id: 'tp_service_soon', group: 'Welcome', name: 'Service starts soon', themeId: 'th_stars', logo: true, title: 'Service starts soon', body: 'Service begins shortly\nPlease find a seat' },

  { id: 'tp_announce', group: 'Announcements', name: 'Announcement', themeId: 'th_announce', logo: true, title: 'Announcement', body: 'Event name\nDay, date and time\nPlace' },
  { id: 'tp_event', group: 'Announcements', name: 'Upcoming event', themeId: 'th_sunset', logo: true, title: 'Upcoming event', body: 'Youth Night\nFriday 7:00 PM\nMain hall' },
  { id: 'tp_weekly', group: 'Announcements', name: 'This week', themeId: 'th_teal', logo: true, title: 'This week', body: 'This week\n---\nWednesday\nMidweek Bible Study, 7:00 PM\n---\nFriday\nPrayer Meeting, 6:30 PM\n---\nSunday\nWorship Service, 10:00 AM' },
  { id: 'tp_volunteers', group: 'Announcements', name: 'Volunteers needed', themeId: 'th_rose', logo: true, title: 'Volunteers needed', body: 'Serve with us\nWe need helpers for kids, media and hospitality\nSign up at the welcome desk' },
  { id: 'tp_birthdays', group: 'Announcements', name: 'Celebrations', themeId: 'th_bokeh', logo: true, title: 'Celebrations', body: 'Happy Birthday\nName, Name and Name' },

  { id: 'tp_worship', group: 'Worship', name: 'Worship', themeId: 'th_glory', title: 'Worship', body: 'Let us worship' },
  { id: 'tp_prayer', group: 'Worship', name: 'Prayer', themeId: 'th_cross', title: 'Prayer', body: 'Prayer' },
  { id: 'tp_prayer_requests', group: 'Worship', name: 'Prayer requests', themeId: 'th_deep_sea', title: 'Prayer requests', body: 'Prayer requests\nWrite them on a card or speak to a prayer team member' },

  { id: 'tp_sermon', group: 'Word', name: 'Sermon title', themeId: 'th_scripture_gold', title: 'Sermon', body: 'Sermon title\nSpeaker name' },
  { id: 'tp_series', group: 'Word', name: 'Sermon series', themeId: 'th_ribbons', title: 'Sermon series', body: 'Series name\nPart 1: Message title' },
  { id: 'tp_points', group: 'Word', name: 'Sermon points', themeId: 'th_scripture_slate', title: 'Sermon points', body: '1. First point\n---\n2. Second point\n---\n3. Third point' },

  { id: 'tp_offering', group: 'Giving and sacraments', name: 'Offering', themeId: 'th_leaks', logo: true, title: 'Offering', body: 'Tithes and offerings\nThank you for your generosity' },
  { id: 'tp_communion', group: 'Giving and sacraments', name: 'Communion', themeId: 'th_cross', title: 'Communion', body: 'Holy Communion' },
  { id: 'tp_baptism', group: 'Giving and sacraments', name: 'Baptism', themeId: 'th_ocean', title: 'Baptism', body: 'Baptism Sunday\nCelebrating new life' },
  { id: 'tp_dedication', group: 'Giving and sacraments', name: 'Child dedication', themeId: 'th_clouds', title: 'Child dedication', body: 'Child dedication\nName' },

  { id: 'tp_name', group: 'Livestream', name: 'Speaker name (lower third)', themeId: 'th_lower', title: 'Speaker name', body: 'Speaker name\nTitle or role' },
  { id: 'tp_stream_welcome', group: 'Livestream', name: 'Welcome online (lower third)', themeId: 'th_lower_light', title: 'Welcome online', body: 'Welcome to everyone watching online' },
];
