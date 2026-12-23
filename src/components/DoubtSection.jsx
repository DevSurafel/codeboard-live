import React from 'react'
import Doubt from './Doubt'

function DoubtSection({ status, setDoubt, doubt, askDoubt, allDoubts }) {
    return (
        <div className='doubt_section_container'>
            <div className="header">
                <h3>Doubt Box</h3>
                <button onClick={() => status(false)}>x</button>
            </div>
            <div className="doubts_wrapper">
                {
                    Object.keys(allDoubts).length > 0 && Object.keys(allDoubts).map((key)=>(<Doubt key={key} username={key} doubttext={allDoubts[key]} />))
                }
            </div>
            <form onSubmit={(e) => askDoubt(e)} className="ask_doubt_wrapper">
                <input type="text" maxLength={500} value={doubt} onChange={(e)=>setDoubt(e.target.value)} />
                <button type='submit' className='btn'>send</button>
            </form>
        </div>
    )
}

export default DoubtSection