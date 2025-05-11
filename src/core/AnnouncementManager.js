import EventEmitter from 'events';

class AnnouncementManager extends EventEmitter {
  constructor() {
    super();
    this.announcements = new Map();
  }

  sendAnnouncement(message, username) {
    const id = Date.now();
    const announcement = {
      id,
      message,
      username,
      timestamp: new Date()
    };
    
    this.announcements.set(id, announcement);
    this.emit('announcement', announcement);
    
    // Auto-remove announcement after 1 hour
    setTimeout(() => {
      this.announcements.delete(id);
    }, 60 * 60 * 1000);
  }

  getAnnouncements() {
    return Array.from(this.announcements.values());
  }
}

// Export singleton instance
export default new AnnouncementManager();