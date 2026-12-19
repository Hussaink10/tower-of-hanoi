/* ============================================================================
 * Stack.js - the Stack ADT, built on a singly linked list (MODEL layer)
 * ----------------------------------------------------------------------------
 * WHAT IS A STACK?
 *   A stack is LIFO: Last In, First Out. Only the TOP item can be touched.
 *
 * ONE PEG = ONE STACK
 *   In Tower of Hanoi you may only take the top disk of a peg, and you may only
 *   place a disk on top of a peg. That is exactly pop() and push().
 *
 * WHY A LINKED LIST AND NOT AN ARRAY?
 *   - No resizing: a full array must be copied to a bigger one; a list never is.
 *   - push and pop are ALWAYS O(1): they only change the "top" pointer.
 *   - It follows the "Stack and Linked List" lecture chapter.
 *
 * Picture of a peg holding disks 3 (bottom), 2, 1 (top):
 *
 *     top -> [1 | next] -> [2 | next] -> [3 | next] -> null
 * ========================================================================== */

/** One link of the list: a value plus a pointer to the node BELOW it. */
class Node {
  constructor(value) {
    this.value = value;
    this.next = null;
  }
}

class LinkedStack {
  constructor() {
    this.top = null;   // pointer to the top node (null = empty stack)
    this.length = 0;   // counted as we go, so size() never walks the list
  }

  /** push - O(1). Put a value on top: one new node, two pointer changes. */
  push(value) {
    const node = new Node(value);
    node.next = this.top;   // the new node points down to the old top
    this.top = node;        // the new node becomes the top
    this.length++;
  }

  /** pop - O(1). Remove the top value and return it. */
  pop() {
    if (this.isEmpty()) {
      throw new Error("Stack underflow: cannot pop from an empty stack.");
    }
    const value = this.top.value;
    this.top = this.top.next;   // the node below becomes the new top
    this.length--;
    return value;
  }

  /** peek - O(1). Look at the top value WITHOUT removing it (null if empty). */
  peek() {
    return this.isEmpty() ? null : this.top.value;
  }

  /** isEmpty - O(1). */
  isEmpty() {
    return this.top === null;
  }

  /** size - O(1), because we keep a counter. */
  size() {
    return this.length;
  }

  /**
   * toArray - O(n). Returns the values from bottom to top.
   * It visits every node, so it is only for READING the state (drawing the
   * board, or giving the solver a snapshot). It never changes the stack.
   */
  toArray() {
    const values = [];
    for (let node = this.top; node !== null; node = node.next) {
      values.push(node.value);   // collected from top to bottom
    }
    return values.reverse();     // flipped to bottom to top
  }
}

if (typeof module !== "undefined") module.exports = { Node, LinkedStack };
