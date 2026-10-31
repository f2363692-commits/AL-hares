import 'dart:async';

import '../../../core/session/app_session.dart';
import '../../../src/rust/api/chat.dart' as api;

export '../../../src/rust/api/chat.dart'
    show ChatContact, ChatEvent, ChatEventKind, ChatMessage;

/// وصول المحادثة إلى النواة: سيل أحداث واحد واتصالات حسب جهة الاتصال.
class ChatService {
  ChatService._();
  static final ChatService instance = ChatService._();

  final _events = StreamController<api.ChatEvent>.broadcast();
  final Map<int, int> _connByContact = {};
  final Map<int, bool> _directByContact = {};
  bool _bound = false;
  bool _hooked = false;

  Stream<api.ChatEvent> get events => _events.stream;

  int? connOf(int contactId) => _connByContact[contactId];
  bool? directOf(int contactId) => _directByContact[contactId];

  /// يبدأ النقل عند دخول المحادثة فقط (NFR-04)، ويغلقه عند قفل الجلسة.
  Future<String> start() async {
    _bind();
    if (!_hooked) {
      _hooked = true;
      AppSession.instance.addLockHook(() => unawaited(stop()));
    }
    return api.chatStart(key: AppSession.instance.requireKey);
  }

  void _bind() {
    if (_bound) return;
    _bound = true;
    api.chatEvents().listen(_onEvent);
  }

  void _onEvent(api.ChatEvent event) {
    final contact = event.contactId;
    switch (event.kind) {
      case api.ChatEventKind.connected:
        if (contact != null) _connByContact[contact] = event.connId.toInt();
      case api.ChatEventKind.closed:
        _connByContact.removeWhere((_, conn) => conn == event.connId.toInt());
      case _:
        break;
    }
    final direct = event.direct;
    if (direct != null) {
      final owner = contact ?? _ownerOf(event.connId.toInt());
      if (owner != null) _directByContact[owner] = direct;
    }
    _events.add(event);
  }

  int? _ownerOf(int connId) {
    for (final entry in _connByContact.entries) {
      if (entry.value == connId) return entry.key;
    }
    return null;
  }

  Future<void> stop() async {
    _connByContact.clear();
    _directByContact.clear();
    await api.chatStop();
  }

  Future<int> connect(int contactId) async {
    final conn = await api.chatConnect(contactId: contactId);
    _connByContact[contactId] = conn.toInt();
    return conn.toInt();
  }

  Future<api.ChatMessage> send(int contactId, String body) {
    final conn = _connByContact[contactId];
    if (conn == null) throw 'الاتصال مغلق';
    return api.chatSend(connId: BigInt.from(conn), body: body);
  }

  Future<bool?> refreshPath(int contactId) async {
    final conn = _connByContact[contactId];
    if (conn == null) return null;
    final direct = await api.chatIsDirect(connId: BigInt.from(conn));
    if (direct != null) _directByContact[contactId] = direct;
    return direct;
  }

  Future<void> close(int contactId) async {
    final conn = _connByContact.remove(contactId);
    if (conn != null) await api.chatClose(connId: BigInt.from(conn));
  }

  Future<List<api.ChatContact>> contacts() => api.listChatContacts();

  Future<List<api.ChatMessage>> messages(int contactId) => api.loadMessages(
    key: AppSession.instance.requireKey,
    contactId: contactId,
  );

  Future<void> deleteConversation(int contactId) =>
      api.deleteConversation(contactId: contactId);

  Future<void> setEndpoint(int contactId, String? endpoint) =>
      api.setContactEndpoint(contactId: contactId, endpointId: endpoint);

  bool isValidEndpoint(String value) => api.validateEndpoint(endpointId: value);

  /// عنواني بلا أي اتصال شبكي.
  Future<String> myAddress() =>
      api.chatMyAddress(key: AppSession.instance.requireKey);
}
