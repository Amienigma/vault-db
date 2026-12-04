/**
 * AccessControlEngine - Role-based access control and permission system
 * for Vault DB. Supports users, roles, permissions, and audit logging.
 */

class AccessControlEngine {
  constructor() {
    this.users = new Map();
    this.roles = new Map();
    this.permissions = new Set(['read', 'write', 'delete', 'admin', 'export', 'query']);
    this.auditLog = [];
    this.initializeDefaults();
  }

  initializeDefaults() {
    this.createRole('admin', ['read', 'write', 'delete', 'admin', 'export', 'query']);
    this.createRole('editor', ['read', 'write', 'query', 'export']);
    this.createRole('viewer', ['read', 'query']);
    this.createUser('system', 'admin');
  }

  createUser(username, roleName = 'viewer') {
    if (this.users.has(username)) {
      throw new Error(`User ${username} already exists`);
    }
    if (!this.roles.has(roleName)) {
      throw new Error(`Role ${roleName} does not exist`);
    }
    const user = {
      username,
      role: roleName,
      createdAt: new Date().toISOString(),
      active: true
    };
    this.users.set(username, user);
    this.log('CREATE_USER', username, { role: roleName });
    return user;
  }

  createRole(name, perms) {
    if (this.roles.has(name)) {
      throw new Error(`Role ${name} already exists`);
    }
    const validPerms = perms.filter(p => this.permissions.has(p));
    this.roles.set(name, { name, permissions: new Set(validPerms) });
    this.log('CREATE_ROLE', name, { permissions: validPerms });
    return this.roles.get(name);
  }

  assignRole(username, roleName) {
    const user = this.users.get(username);
    if (!user) throw new Error(`User ${username} not found`);
    if (!this.roles.has(roleName)) throw new Error(`Role ${roleName} not found`);
    const oldRole = user.role;
    user.role = roleName;
    this.log('ASSIGN_ROLE', username, { from: oldRole, to: roleName });
    return user;
  }

  hasPermission(username, permission) {
    const user = this.users.get(username);
    if (!user || !user.active) return false;
    const role = this.roles.get(user.role);
    if (!role) return false;
    return role.permissions.has(permission) || role.permissions.has('admin');
  }

  checkAccess(username, action, resource = null) {
    const allowed = this.hasPermission(username, action);
    this.log('CHECK_ACCESS', username, { action, resource, allowed });
    return allowed;
  }

  deactivateUser(username) {
    const user = this.users.get(username);
    if (user) {
      user.active = false;
      this.log('DEACTIVATE_USER', username);
    }
  }

  activateUser(username) {
    const user = this.users.get(username);
    if (user) {
      user.active = true;
      this.log('ACTIVATE_USER', username);
    }
  }

  getUser(username) {
    return this.users.get(username);
  }

  listUsers() {
    return Array.from(this.users.values());
  }

  listRoles() {
    return Array.from(this.roles.values()).map(r => ({
      name: r.name,
      permissions: Array.from(r.permissions)
    }));
  }

  log(action, actor, details = {}) {
    this.auditLog.push({
      timestamp: new Date().toISOString(),
      action,
      actor,
      details
    });
    if (this.auditLog.length > 1000) {
      this.auditLog.shift();
    }
  }

  getAuditLog(limit = 50) {
    return this.auditLog.slice(-limit);
  }

  addPermissionToRole(roleName, permission) {
    const role = this.roles.get(roleName);
    if (role && this.permissions.has(permission)) {
      role.permissions.add(permission);
      this.log('ADD_PERMISSION', roleName, { permission });
    }
  }

  removePermissionFromRole(roleName, permission) {
    const role = this.roles.get(roleName);
    if (role) {
      role.permissions.delete(permission);
      this.log('REMOVE_PERMISSION', roleName, { permission });
    }
  }

  filterByAccess(username, items, getPermission) {
    return items.filter(item => this.hasPermission(username, getPermission(item)));
  }
}

module.exports = AccessControlEngine;
