import React from 'react'
import Avatar from "react-avatar"

function Client({ username, isSelf }) {
  return (
    <div className='client'>
        <Avatar name={username} size={50} round="50px" />
        <span className='userName'> {username}{isSelf ? ' (you)' : ''} </span>
    </div>
  )
}

export default Client
